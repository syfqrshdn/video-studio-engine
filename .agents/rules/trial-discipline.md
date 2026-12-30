# Multi-Trial Iteration Discipline

Creative winners on TikTok Affiliate come from rapid, hypothesis-driven iteration across visual styles, hooks, and pacing—not from polishing a single UI guess in isolation.

## 1. Never Lock Into One Visual UI
- Never hardcode a visual theme inside `src/engine/`.
- For every new product, aim to test at least **2 distinct Style Kits** (e.g., `_starter-blueprint` vs. `_starter-minimal` or `_starter-native-ugc`, or a custom product-specific kit) before committing to a final visual direction.
- Creating a brand-new Style Kit under `src/styles/<kit-id>/` is always encouraged when starter kits don't match the product's buyer psychology.

## 2. Non-Destructive Trials Only
- Every rendered trial lives in its own directory: `src/projects/<slug>/trials/t01/`, `t02/`, `t03/`, ...
- **Never overwrite a rendered trial (`t01`)** when changing Style Kit, hook copy, scene order, pacing, or SFX mix. Branch a new trial (`t02`) instead so you can compare `t01-audit-sheet.png` vs `t02-audit-sheet.png` and `t01.mp4` vs `t02.mp4` side-by-side on your iPhone.
- Small bug fixes before a trial's first render may stay in the same `tXX` folder; once reviewed, freeze that trial and branch.

## 3. Mandatory `TRIAL_LOG.md` Ledger
Every product MUST maintain `src/projects/<slug>/TRIAL_LOG.md`. For each trial, log:
- **Trial ID & Composition ID** (e.g. `t01` / `TemplateT01`)
- **Style Kit ID** (e.g. `_starter-blueprint`)
- **Duration & FPS** (e.g. `5.0s / 300f @ 60fps`)
- **Hypothesis** (what hook, visual angle, or pacing bet this trial tests)
- **Changes from Previous Trial**
- **Audit Sheet & Mobile Playback Notes** (safe-zone clearance, readability on 6.1" iPhone, pacing)
- **Verdict**: `PENDING` | `KEEP` | `ITERATE` | `DISCARD` | `PROMOTED`

## 4. Promotion Gate (`final/`)
- Nothing renders to `out/<slug>/final/<slug>-final.mp4` (`output_tier: final`) until:
  1. The operator explicitly approves a specific trial ID (`tXX`).
  2. `tXX-audit-sheet.png` passes all 6 frames for safe-zone clearance and product cutout fidelity.
  3. `TRIAL_LOG.md` marks `tXX` as `PROMOTED` with date and rationale.
