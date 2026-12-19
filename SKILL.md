---
name: layout-shift-regression
description: Measure, diagnose, and fix unexpected layout movement in a web app, then compare the same browser scenario before and after the change. Use for CLS regressions, jumping buttons or text, late-loading images or fonts, and layout shifts after interacting with a page.
license: MIT
metadata:
  version: "1.1.0"
---

# Layout shift regression

Start with the routes and interactions the user named. When no repro is given, pick representative routes and the main flow on each. Keep an audit read-only when the request is to diagnose. For a requested fix, capture the baseline before editing.

1. Reproduce in a clean Chromium context. Use a phone-width and desktop-width run when both matter. Record the viewport, browser, cache and throttling settings, fixture data, interaction steps, and the wait condition for late content. Match these across the baseline and retest. Use existing browser tooling or [the bundled capture command](references/capture.md) with a JSON scenario.
2. Record one full document per trace. Mark the beginning of the interaction phase, then repeat the same actions after the fix. For a step that reloads or navigates, start a separate destination trace and label it as such. Keep sample size and timing visible. Report CLS over the full trace and load/interaction contributions separately. A recent-input entry can still explain a UI jump and belongs in the visual review.
3. Use timestamps and moved rectangles to find what changed nearby. For example, a button may move because a message above it grew. Read [causes and fixes](references/causes.md) when diagnosing unfamiliar movement. Prefer the smallest change that reserves the required space or keeps the interaction stable.
4. Repeat the same scenario after the change. Use `scripts/cls-report.mjs` to compare compatible traces. Recheck the affected controls in the browser. Add matched screenshots or video when the movement is visual or the user requests evidence. Keep screenshots and recordings with the test artifacts.

Report the observed route, viewport, phase, cause, fix, before/after results, and remaining gaps. Label measurements as lab results. If browser instrumentation is unavailable, state which findings come from a visual recording or code inspection and which still need measurement.
