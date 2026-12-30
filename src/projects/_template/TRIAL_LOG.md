# Trial Log: `_template`

Permanent iteration ledger for `_template` smoke-test trials. Never overwrite prior rendered trials; always branch a new `tXX` folder.

| Trial | Composition ID | Style Kit | Duration | Hypothesis | Verdict |
| :--- | :--- | :--- | :--- | :--- | :--- |
| `t01` | `TemplateT01` | `_starter-blueprint` | 5.00s (300f @ 60fps) | Technical dark CAD aesthetic with hairline `@remotion/paths` L-callout & telemetry ring fits spec-heavy gadgets inside TikTok safe zones. | `PENDING` |
| `t02` | `TemplateT02` | `_starter-minimal` | 5.00s (300f @ 60fps) | Warm-white editorial layout with highlighter swipe & tilted cards delivers stronger daylight readability on 6.1" iPhones using identical copy. | `PENDING` |
| `t03` | `Template3D` | `_starter-blueprint` + `Product3DStage` | 5.00s (300f @ 60fps) | Verify headless Linux WebGL (`--gl=angle`) renders 3D CAD grid, rim lighting, contact shadows, 3D callout rings/leaders, and 1-to-1 real `.png` cutout plane with zero blank/black frames. | `PENDING` |

---

## Trial Entries

### `t01` — `TemplateT01` (`_starter-blueprint`)
- **Hypothesis:** Verify UI-agnostic engine + `_starter-blueprint` Style Kit, exact 300-frame `TransitionSeries` overlap math (`105 + 120 + 105 - 15 - 15 = 300`), graceful `MediaStage` placeholders, and `@remotion/sfx` fallbacks.
- **Audit Sheet Notes:** Pending mobile inspection of `out/_template/trials/t01-audit-sheet.png`.
- **AI Disclosure Required:** `false`
- **Verdict:** `PENDING`

### `t02` — `TemplateT02` (`_starter-minimal`)
- **Hypothesis:** Prove hot-swappable UI by rendering the exact same `TEMPLATE_COPY` through `_starter-minimal` with editorial slide transitions and highlighter swipe—zero edits to `src/engine/`.
- **Changes from `t01`:** Swapped Style Kit (`_starter-blueprint` → `_starter-minimal`) and transition presentation (`wipe` → `slide`).
- **Audit Sheet Notes:** Pending mobile inspection of `out/_template/trials/t02-audit-sheet.png`.
- **AI Disclosure Required:** `false`
- **Verdict:** `PENDING`

### `t03` — `Template3D` (`Product3DStage` WebGL Smoke Test)
- **Hypothesis:** Verify deterministic `@remotion/three` WebGL rendering (`Config.setChromiumOpenGlRenderer('angle')` + `--gl=angle` with `swiftshader` fallback) renders a real 1-to-1 `.png` cutout plane (and supports `.glb` auto-discovery) inside a 3D CAD studio with zero blank/black frames on GitHub Actions `ubuntu-latest`.
- **Audit Sheet Notes:** Pending mobile inspection of `out/_template/trials/t03-audit-sheet.png`.
- **AI Disclosure Required:** `false`
- **Verdict:** `PENDING`
