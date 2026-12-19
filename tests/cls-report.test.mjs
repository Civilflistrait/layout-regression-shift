import assert from "node:assert/strict";
import test from "node:test";
import { compare, summarize } from "../scripts/cls-report.mjs";

const shift = (timeMs, value, hadRecentInput = false) => ({ timeMs, value, hadRecentInput });

function trace(entries, overrides = {}) {
  return {
    version: 1,
    supported: true,
    scenario: "filters",
    profile: "chromium-cold",
    viewport: { width: 390, height: 844 },
    durationMs: 10000,
    flowStartMs: null,
    entries,
    ...overrides,
  };
}

test("recent-input shifts stay in the report and cannot bridge a CLS window", () => {
  const result = summarize(trace([shift(1000, 0.25), shift(600, 0.9, true), shift(0, 0.125)]));

  assert.deepEqual(result.document, { score: 0.25, startMs: 1000, endMs: 1000 });
  assert.equal(result.recentInputEntries, 1);
  assert.deepEqual(result.entries.map((entry) => entry.timeMs), [0, 600, 1000]);
});

test("a shift at the five-second boundary starts a new window", () => {
  const entries = [0, 900, 1800, 2700, 3600, 4500].map((time) => shift(time, 0.125));
  const result = summarize(trace([...entries, shift(5000, 0.5)]));

  assert.deepEqual(result.document, { score: 0.75, startMs: 0, endMs: 4500 });
});

test("the full document window can span load and interaction", () => {
  const before = trace([shift(500, 0.125), shift(850, 0.25)], { flowStartMs: 850 });
  const after = trace([shift(500, 0.125)], { flowStartMs: 900 });
  const result = compare(before, after);

  assert.equal(result.before.load.score, 0.125);
  assert.equal(result.before.flow.score, 0.25);
  assert.equal(result.before.document.score, 0.375);
  assert.deepEqual(result.delta, { document: -0.25, load: 0, flow: -0.25 });
  assert.deepEqual(result.before.entries.map((entry) => entry.phase), ["load", "flow"]);
});

test("an unsupported browser or incompatible trace does not produce a score", () => {
  assert.throws(() => summarize(trace([], { supported: false })), /LayoutShift support/);
  assert.throws(() => compare(trace([]), trace([], { flowStartMs: 1000 })), /interaction coverage/);
  assert.throws(() => compare(trace([]), trace([], { viewport: { width: 1440, height: 900 } })), /viewport/);
});
