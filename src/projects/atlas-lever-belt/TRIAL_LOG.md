# Trial Log: `atlas-lever-belt` (Atlas Originals Lever Belt)

Permanent iteration ledger for Product #1 (`atlas-lever-belt`). Never overwrite a rendered trial (`t01`); always branch `t02`, `t03`, ... when testing a new Style Kit, hook, or pacing change.

| Trial | Composition ID | Style Kit | Duration | Hypothesis | Verdict |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `t01` | `AtlasBeltT01` | `_starter-blueprint` | 24.00s (1440f @ 60fps) | Dark CAD blueprint grid + telemetry rings + light graph-paper contrast flip on Beat 5 maximizes authority for biomechanics & powerlifting specs. | `PENDING` |
| `t02` | `AtlasBeltT02` | `_starter-minimal` | 24.00s (1440f @ 60fps) | High-contrast warm-white editorial layout with bold grotesk typography & highlighter swipes improves scroll-stop readability in bright daytime feeds using identical copy & assets. | `PENDING` |

---

## Trial Entries

### `t01` — `AtlasBeltT01` (`_starter-blueprint`)
- **Hypothesis:** Biomechanics proof (`+15–40% IAP`, `+6–9% Concentric Bar Speed`, `~5–15% Top-End Load Output`) paired with dark navy CAD telemetry, `@remotion/paths` L-callouts, diagonal lift wipes, and a bright graph-paper pattern interrupt on Beat 5 will command authority with serious squat/deadlift lifters.
- **Timeline:** 7 beats (`210f + 240f + 210f + 240f + 150f + 240f + 150f` net = `1440f` exact @ 60fps with 6×12f transitions).
- **Audio:** 12 frame-accurate `SfxCue` hits via `AudioRig` (`@remotion/sfx` fallbacks active while `sfx/` is empty).
- **Audit Sheet Notes:** Pending mobile inspection of `out/atlas-lever-belt/trials/t01-audit-sheet.png`.
- **AI Disclosure Required:** `true` (verify once final keyframes are uploaded).
- **Verdict:** `PENDING`

### `t02` — `AtlasBeltT02` (`_starter-minimal`)
- **Hypothesis:** Same 7-beat script, timing, and assets rendered in `_starter-minimal` (warm paper canvas, hard-bordered editorial cards, animated yellow highlighter swipe, clean product stage) will feel cleaner, faster to scan muted on an iPhone, and stand out from dark gym edits.
- **Changes from `t01`:** Swapped Style Kit (`_starter-blueprint` → `_starter-minimal`), editorial slide/fade transitions, warm frosted telemetry backdrop, and inverted ink-card Beat 5 tip contrast.
- **Audit Sheet Notes:** Pending mobile inspection of `out/atlas-lever-belt/trials/t02-audit-sheet.png`.
- **AI Disclosure Required:** `true` (verify once final keyframes are uploaded).
- **Verdict:** `PENDING`
