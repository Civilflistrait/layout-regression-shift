import { readFileSync } from "node:fs";
import { pathToFileURL } from "node:url";

function isNonnegativeNumber(value) {
  return Number.isFinite(value) && value >= 0;
}

function validateTrace(trace) {
  if (trace?.version !== 1 || trace.supported !== true) {
    throw new Error("Expected a version 1 trace from a browser with LayoutShift support.");
  }

  const { scenario, profile, viewport, durationMs, flowStartMs, entries } = trace;
  if (
    typeof scenario !== "string" || !scenario.trim() ||
    typeof profile !== "string" || !profile.trim() ||
    !Number.isInteger(viewport?.width) || viewport.width <= 0 ||
    !Number.isInteger(viewport?.height) || viewport.height <= 0
  ) {
    throw new Error("Set a scenario, capture profile, and positive viewport dimensions on the trace.");
  }
  if (
    !isNonnegativeNumber(durationMs) || durationMs === 0 ||
    (flowStartMs !== null && (!isNonnegativeNumber(flowStartMs) || flowStartMs > durationMs)) ||
    !Array.isArray(entries)
  ) {
    throw new Error("Invalid trace duration, flow marker, or entries.");
  }
  for (const entry of entries) {
    if (
      !isNonnegativeNumber(entry?.timeMs) || entry.timeMs > durationMs ||
      !isNonnegativeNumber(entry.value) || entry.value > 1 ||
      typeof entry.hadRecentInput !== "boolean"
    ) {
      throw new Error("A layout-shift entry has an invalid time, value, or input flag.");
    }
  }
}

function largestWindow(entries) {
  let best = { score: 0, startMs: null, endMs: null };
  let current;
  for (const entry of entries) {
    if (entry.hadRecentInput || entry.value === 0) continue;

    if (
      !current || entry.timeMs - current.endMs >= 1000 ||
      entry.timeMs - current.startMs >= 5000
    ) {
      current = { score: 0, startMs: entry.timeMs, endMs: entry.timeMs };
    }
    current.endMs = entry.timeMs;
    current.score += entry.value;
    if (current.score > best.score) best = { ...current };
  }
  return best;
}

export function summarize(trace) {
  validateTrace(trace);
  const entries = [...trace.entries].sort((a, b) => a.timeMs - b.timeMs);
  const duringFlow = (entry) => trace.flowStartMs !== null && entry.timeMs >= trace.flowStartMs;
  return {
    scenario: trace.scenario,
    profile: trace.profile,
    viewport: trace.viewport,
    durationMs: trace.durationMs,
    flowStartMs: trace.flowStartMs,
    document: largestWindow(entries),
    load: largestWindow(entries.filter((entry) => !duringFlow(entry))),
    flow: trace.flowStartMs === null ? null : largestWindow(entries.filter(duringFlow)),
    recentInputEntries: entries.filter((entry) => entry.hadRecentInput).length,
    entries: entries.map((entry) => ({ ...entry, phase: duringFlow(entry) ? "flow" : "load" })),
  };
}

export function compare(beforeTrace, afterTrace) {
  const before = summarize(beforeTrace);
  const after = summarize(afterTrace);
  if (
    before.scenario !== after.scenario || before.profile !== after.profile ||
    before.viewport.width !== after.viewport.width || before.viewport.height !== after.viewport.height ||
    (before.flow === null) !== (after.flow === null)
  ) {
    throw new Error("Compare traces with the same scenario, profile, viewport, and interaction coverage.");
  }
  return {
    before,
    after,
    delta: {
      document: after.document.score - before.document.score,
      load: after.load.score - before.load.score,
      flow: before.flow === null ? null : after.flow.score - before.flow.score,
    },
  };
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const paths = process.argv.slice(2);
  if (paths.length === 0 || paths.length > 2 || paths.includes("--help")) {
    console.log("Usage: node scripts/cls-report.mjs TRACE.json [AFTER.json]");
    process.exitCode = paths.length === 1 && paths[0] === "--help" ? 0 : 2;
  } else {
    try {
      const [before, after] = paths.map((path) => JSON.parse(readFileSync(path, "utf8").replace(/^\uFEFF/, "")));
      const result = paths.length === 1 ? summarize(before) : compare(before, after);
      console.log(JSON.stringify(result, null, 2));
    } catch (error) {
      console.error(`Could not report CLS. ${error.message}`);
      process.exitCode = 2;
    }
  }
}
