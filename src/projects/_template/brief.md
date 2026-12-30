# Product Brief: `_template` (Studio Smoke Test)

> **Status:** INFRASTRUCTURE SMOKE TEST ONLY (not a real product video).

## 1. Purpose
Proves end-to-end iPhone-operable studio readiness across two distinct pluggable Style Kits (`_starter-blueprint` in `t01` and `_starter-minimal` in `t02`) sharing one Zod-validated `copy.ts` without modifying `src/engine/`.

## 2. Format & Duration
- **Canvas:** `1080 × 1920` (9:16 vertical)
- **Frame Rate:** `60 fps`
- **Duration:** `5.00s` (`300 frames`)
- **Audio:** Zero-VO default; frame-accurate SFX cues with `@remotion/sfx` fallbacks.

## 3. Asset Inventory (`public/projects/_template/`)
- `raw/` — Ignored by git (`.gitkeep` preserved)
- `product/hero-cutout.png` — Intentionally absent in smoke test to verify `MediaStage` graceful placeholder rendering
- `keyframes/proof-closeup.png` — Intentionally absent in smoke test to verify `MediaStage` graceful placeholder rendering
- `clips/` — Empty (`.gitkeep`)
- `sfx/` — Empty (`.gitkeep`, verifies `@remotion/sfx` automatic fallback)

## 4. Compliance & Disclosure
- `aiDisclosureRequired`: `false`
- Safe Zone target: `top >= 270`, `bottom <= 1498`, `left >= 60`, `right <= 907`
- Headline beat budget: 5–9 words max per beat
