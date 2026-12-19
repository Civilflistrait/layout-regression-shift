# Causes and fixes

Start with the first unexpected shift in a reproducible window. The trace names what moved. A preceding or adjacent element that changed size often caused it. Check computed dimensions and the source of the late update before editing CSS.

| What moved | What to check | Candidate fix |
| --- | --- | --- |
| Content below a late image, video or embed | The slot has no initial dimensions | Reserve the asset's aspect ratio or a realistic responsive slot before it loads |
| Text wraps differently after the font loads | The fallback uses different glyph or line metrics | Match fallback metrics and verify wrapping at the affected widths |
| A submit button jumps after validation | An inline message is inserted above its row | Keep message space in the form or place the feedback where it leaves the control reachable |
| A row shifts when a price or counter changes | The text grows or digits have different widths | Use tabular numerals where supported and reserve width for the expected value range |
| Search, loading, or empty state changes page height | Placeholder and result geometry differ | Align the initial and final layout. Verify short, empty, and long result cases |
| Content is pushed by a banner after the page settles | An asynchronous insert changes document flow | Reserve a slot at first render or use a placement that leaves the current content stable |

Recheck responsive line wrapping, keyboard focus, and hit targets near any changed layout. Preserve content visibility throughout loading. [Common CLS causes](https://web.dev/articles/optimize-cls)
