import { createHash } from "node:crypto";
import { readFile, writeFile } from "node:fs/promises";
import { createRequire } from "node:module";
import { resolve } from "node:path";
import { setTimeout as delay } from "node:timers/promises";
import { fileURLToPath, pathToFileURL } from "node:url";
import { summarize } from "./cls-report.mjs";

const probe = fileURLToPath(new URL("./observe.js", import.meta.url));
const actionTypes = new Set(["click", "fill", "waitFor"]);
const channels = new Set(["chrome", "msedge"]);
const scenarioKeys = new Set([
  "scenario", "url", "viewport", "channel", "ready", "network", "actions", "settleMs", "timeoutMs",
]);

function isText(value) {
  return typeof value === "string" && value.trim().length > 0;
}

function isInteger(value, minimum, maximum = Number.MAX_SAFE_INTEGER) {
  return Number.isSafeInteger(value) && value >= minimum && value <= maximum;
}

export function readScenario(config) {
  if (!config || typeof config !== "object" || Array.isArray(config)) {
    throw new Error("A scenario must be a JSON object.");
  }
  const unknown = Object.keys(config).filter((key) => !scenarioKeys.has(key));
  if (unknown.length) throw new Error(`Unknown scenario settings: ${unknown.join(", ")}.`);

  const {
    scenario, viewport, channel, ready, network, actions = [],
    settleMs = 800, timeoutMs = 15_000,
  } = config;
  const url = isText(config.url) && URL.canParse(config.url) ? new URL(config.url) : null;
  if (!isText(scenario) || !url || !["http:", "https:"].includes(url.protocol) || url.username || url.password) {
    throw new Error("Set a nonempty scenario name and an HTTP(S) URL without embedded credentials.");
  }
  if (!isInteger(viewport?.width, 1) || !isInteger(viewport?.height, 1)) {
    throw new Error("Set positive integer viewport.width and viewport.height.");
  }
  if (channel !== undefined && !channels.has(channel)) {
    throw new Error("Use chrome or msedge as the channel, or omit it for Playwright's Chromium.");
  }
  if (ready !== undefined && !isText(ready)) throw new Error("The ready selector must be nonempty.");
  if (!isInteger(settleMs, 0, 60_000) || !isInteger(timeoutMs, 1, 60_000)) {
    throw new Error("Set settleMs between 0 and 60000 and timeoutMs between 1 and 60000.");
  }
  if (network !== undefined && (
    !isInteger(network?.latencyMs, 0) || !isInteger(network?.downloadKbps, 1) ||
    !isInteger(network?.uploadKbps, 1)
  )) {
    throw new Error("Network throttling needs latencyMs and positive downloadKbps and uploadKbps.");
  }
  if (!Array.isArray(actions)) throw new Error("Actions must be an array.");
  for (const [index, step] of actions.entries()) {
    if (!actionTypes.has(step?.action) || !isText(step.selector) ||
        (step.action === "fill" && typeof step.value !== "string")) {
      throw new Error(`Invalid action at index ${index}. Supply click, fill, or waitFor and a selector. Fill also needs a string value.`);
    }
  }

  return {
    scenario,
    url: url.href,
    viewport: { width: viewport.width, height: viewport.height },
    channel,
    ready,
    network: network && {
      latencyMs: network.latencyMs,
      downloadKbps: network.downloadKbps,
      uploadKbps: network.uploadKbps,
    },
    settleMs,
    timeoutMs,
    actions: actions.map(({ action, selector, value }) =>
      action === "fill" ? { action, selector, value } : { action, selector }),
  };
}

function loadChromium(scenarioPath) {
  const require = createRequire(scenarioPath);
  for (const name of ["playwright", "@playwright/test", "playwright-core"]) {
    let path;
    try {
      path = require.resolve(name);
    } catch (error) {
      if (error.code === "MODULE_NOT_FOUND") continue;
      throw error;
    }
    return require(path).chromium;
  }
  throw new Error("Playwright was unavailable. Place the scenario in a project with playwright, @playwright/test, or playwright-core.");
}

async function settle(page, milliseconds) {
  await delay(milliseconds);
  await page.evaluate(() => new Promise((resolve) => {
    requestAnimationFrame(() => requestAnimationFrame(resolve));
  }));
}

async function capture(chromium, settings) {
  const browser = await chromium.launch({ channel: settings.channel, timeout: settings.timeoutMs });
  try {
    const context = await browser.newContext({ viewport: settings.viewport, serviceWorkers: "block" });
    const page = await context.newPage();
    page.setDefaultTimeout(settings.timeoutMs);
    await page.addInitScript({ path: probe });
    const cdp = await context.newCDPSession(page);
    await cdp.send("Network.enable");
    await cdp.send("Network.setCacheDisabled", { cacheDisabled: true });
    if (settings.network) {
      const { latencyMs, downloadKbps, uploadKbps } = settings.network;
      await cdp.send("Network.emulateNetworkConditions", {
        offline: false,
        latency: latencyMs,
        downloadThroughput: downloadKbps * 125,
        uploadThroughput: uploadKbps * 125,
      });
    }

    const origin = new URL(settings.url).origin;
    const response = await page.goto(settings.url, { waitUntil: "load" });
    if (!response?.ok()) throw new Error(`The starting page returned HTTP ${response?.status() ?? "unknown"}.`);
    if (new URL(page.url()).origin !== origin) {
      throw new Error("The starting page redirected to another origin.");
    }
    if (settings.ready) await page.locator(settings.ready).waitFor({ state: "visible" });
    await settle(page, settings.settleMs);
    const documentTimeOrigin = await page.evaluate(() => performance.timeOrigin);
    if (new URL(page.url()).origin !== origin) throw new Error("The page moved to another origin before capture.");

    if (settings.actions.length) {
      await page.evaluate(() => window.__layoutShiftRegression.markFlow());
      for (const step of settings.actions) {
        const element = page.locator(step.selector);
        switch (step.action) {
          case "click":
            await element.click();
            break;
          case "fill":
            await element.fill(step.value);
            break;
          case "waitFor":
            await element.waitFor({ state: "visible" });
            break;
        }
        if (await page.evaluate(() => performance.timeOrigin) !== documentTimeOrigin) {
          throw new Error("The flow navigated to a new document. Capture the destination as a separate scenario.");
        }
      }
      await settle(page, settings.settleMs);
    }

    const measured = await page.evaluate(() => window.__layoutShiftRegression.read());
    if (settings.actions.length && measured.flowStartMs === null) {
      throw new Error("The flow navigated to a new document. Capture the destination as a separate scenario.");
    }

    const captureProfile = createHash("sha256")
      .update(JSON.stringify({ settings, browser: browser.version(), finalUrl: page.url() }))
      .digest("hex");
    const trace = {
      ...measured,
      scenario: settings.scenario,
      profile: "playwright-cold-" + captureProfile,
      viewport: settings.viewport,
    };
    summarize(trace);
    return trace;
  } finally {
    await browser.close();
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const args = process.argv.slice(2);
  if (args.length === 1 && args[0] === "--help") {
    console.log("Usage: node scripts/capture.mjs SCENARIO.json TRACE.json");
  } else if (args.length !== 2) {
    console.error("Usage: node scripts/capture.mjs SCENARIO.json TRACE.json");
    process.exitCode = 2;
  } else {
    try {
      const scenarioPath = resolve(args[0]);
      const source = (await readFile(scenarioPath, "utf8")).replace(/^\uFEFF/, "");
      const scenario = readScenario(JSON.parse(source));
      const trace = await capture(loadChromium(scenarioPath), scenario);
      await writeFile(args[1], JSON.stringify(trace, null, 2) + "\n", { flag: "wx" });
      console.log(`Captured ${trace.entries.length} layout shifts in ${args[1]}.`);
    } catch (error) {
      console.error(`Could not capture layout shifts. ${error.message}`);
      process.exitCode = 2;
    }
  }
}
