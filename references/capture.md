# Capture equivalent browser runs

Use [the capture command](../scripts/capture.mjs) with a JSON scenario, or load [the observer](../scripts/observe.js) in the Chromium harness the project already uses. Capture runs in a fresh browser context with service workers blocked and the HTTP cache disabled. Use the existing harness for scenarios that depend on service workers.

## Run a JSON scenario

Copy [the sample](../assets/scenario.json) into the target project and set the URL and selectors. The command resolves `playwright`, `@playwright/test`, or `playwright-core` from the scenario's directory. It uses Playwright's installed Chromium by default. Set `"channel": "chrome"` or `"channel": "msedge"` to use that installed browser. [Playwright browser setup](https://playwright.dev/docs/browsers)

```sh
node scripts/capture.mjs path/to/project/cls-scenario.json before.json
# After applying and rebuilding the fix at the same target URL:
node scripts/capture.mjs path/to/project/cls-scenario.json after.json
node scripts/cls-report.mjs before.json after.json
```

| Setting | Meaning |
| --- | --- |
| `scenario`, `url`, `viewport` | Scenario name, HTTP(S) target, and CSS viewport width and height |
| `ready` | Optional selector that must be visible after navigation |
| `actions` | Ordered `click`, `fill`, or `waitFor` steps, each with a Playwright selector. A fill step also needs a string `value`. Skip actions for a load-only measurement. |
| `settleMs` | Observation interval after load readiness and after the last action. Defaults to 800 ms. |
| `timeoutMs` | Timeout for a browser launch or a browser action. Defaults to 15,000 ms. |
| `network` | Optional `latencyMs`, `downloadKbps` and `uploadKbps` for throttled capture |

Add a `waitFor` step for the part of the page that changes last. Use test values for fills. A flow that opens a new document belongs in a separate capture, and reruns need a new output filename. The profile includes the scenario settings, browser version, and final URL. Repeat a comparison with the same project data and browser build.

## Use an existing harness

Inject the observer before navigation. In Playwright, call `page.addInitScript({ path })` with the path to `observe.js`. For an interaction trace, call `window.__layoutShiftRegression.markFlow()` in the page just before the first action. Read `window.__layoutShiftRegression.read()` after the final paint. Save those fields with the run's `scenario`, `profile` and `viewport: {width, height}` for comparison.

## Interpret the results

- `document.score` is the maximum CLS session window in the observed document. It can span the boundary between load and interaction.
- `load.score` and `flow.score` recalculate the same window rule within those subsets. `flow` is null when no flow was recorded. The phase scores should never be added together.
- The signed delta is after minus before. Retest inconsistent results and compare the individual runs before drawing a conclusion. Use consistent network conditions, timings and fixture data.
- Recent-input movements are kept with the timeline. Inspect the trace and the UI to distinguish a requested movement from a delayed or distracting one. The observer records the top document. Use visual or frame-specific checks for transforms, off-screen movement and iframe internals. [CLS definition](https://web.dev/articles/cls) · [LayoutShift API](https://developer.mozilla.org/en-US/docs/Web/API/LayoutShift)
