<h1 align="center">Layout Shift Regression</h1>

<p align="center">Replay the same Chromium scenario before and after a fix. See what moved and compare Cumulative Layout Shift (CLS).</p>

<p align="center">
  <a href="#install-with-npx">Install</a> ·
  <a href="#capture-and-compare">Capture and compare</a> ·
  <a href="#read-the-report">Read the report</a>
</p>

![A local Chromium fixture at 390 × 844. CLS falls from 0.057 to 0.000 after space is reserved for late content.](assets/readme-cover.png)

## Install with npx

Run this from your project to install the skill for Codex. The Skills CLI requires Node.js 22.20 or newer. Add `-g` to install across projects.

```sh
npx skills add Civilflistrait/layout-regression-shift --skill layout-shift-regression -a codex
```

<details>
<summary>Install from an extracted ZIP or local checkout</summary>

Run this from the directory containing `SKILL.md`.

```sh
npx skills add . --skill layout-shift-regression -a codex
```

</details>

Then give the agent a page and an interaction to reproduce.

> Use `$layout-shift-regression` on the mobile results page. Capture the jump after **Apply filters**, fix it, and compare the same run.

## Capture and compare

1. Copy the [JSON scenario](assets/scenario.json) into the app's project. Set the test URL, viewport, and selectors. Use the project's Playwright installation.
2. From this repository's root, capture the baseline. Apply the fix and rebuild the app at the same URL before capturing the second trace.

```sh
node scripts/capture.mjs path/to/project/cls-scenario.json before.json
# Run this after the fix is live at the same URL.
node scripts/capture.mjs path/to/project/cls-scenario.json after.json
node scripts/cls-report.mjs before.json after.json
```

The capture command opens a fresh Chromium context with the HTTP cache disabled. Use `channel` to select an installed Chrome or Edge, and keep the viewport, fixture data and observation window consistent across runs. The standalone scripts run on Node.js 20 or newer. [Scenario settings and browser setup](references/capture.md)

## Read the report

| Report field | What it tells you |
| --- | --- |
| **Document** | Peak CLS session window in the observed document |
| **Load and flow** | Peak session windows during page load and after the first scripted action |
| **Timeline** | Shift timestamps, moved rectangles, and whether the movement followed recent input |

Use the moved rectangles to locate nearby changes, such as a late image stretching the space above a button. Inspect the candidate fix at the affected viewport and repeat the same scenario. [Common causes and fixes](references/causes.md)

## Repository layout

```text
SKILL.md       Agent instructions
scripts/       Capture command, browser observer, and CLS reporter
references/    Scenario setup and diagnosis guide
assets/        Sample scenario and README preview
tests/         Node.js test suite
```

Keep these directories alongside `SKILL.md` when publishing an extracted package.

## License and credits

An independent adaptation of Emil Kowalski's `fix-layout-shift`, with a reusable Chromium capture command and before/after reporting. [Original skill](https://github.com/emilkowalski/skills/tree/2f93ed7588b98677c9c7906ff60f9691dc4dd50a/skills/fix-layout-shift) · [MIT license](LICENSE)
