import assert from "node:assert/strict";
import test from "node:test";
import { readScenario } from "../scripts/capture.mjs";

const scenario = {
  scenario: "search-filters",
  url: "http://127.0.0.1:3000/search",
  viewport: { x: 0, width: 390, height: 844 },
  actions: [{ action: "fill", selector: "#search", value: "" }],
};

test("the scenario normalizes viewport and step fields for comparisons", () => {
  const result = readScenario(scenario);
  assert.deepEqual(result.viewport, { width: 390, height: 844 });
  assert.deepEqual(result.actions, [{ action: "fill", selector: "#search", value: "" }]);
  assert.equal(result.settleMs, 800);
});

test("a misspelled actions key cannot silently turn a flow into a load-only measurement", () => {
  assert.throws(() => readScenario({ ...scenario, interactions: scenario.actions }), /interactions/);
});

test("invalid inputs do not launch a browser", () => {
  assert.throws(() => readScenario({ ...scenario, url: "file:///test.html" }), /HTTP/);
  assert.throws(() => readScenario({ ...scenario, actions: [{ action: "fill", selector: "#search" }] }), /Fill/);
  assert.throws(() => readScenario({ ...scenario, network: { latencyMs: 200 } }), /Network throttling/);
});
