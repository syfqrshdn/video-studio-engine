# tiktok-video-hq

Permanent, **100% iPhone-operable** TikTok Affiliate Video Making HQ powered by Remotion (`4.0.552`) and GitHub Actions.

## 1-Tap iPhone Cloud Render
1. Open this repo in the **GitHub Mobile app** (or iOS Safari).
2. Tap **Actions → Render Trial (iPhone Cloud Renderer) → Run workflow**.
3. Choose:
   - `composition_id`: e.g. `TemplateT01` or `TemplateT02`
   - `project_slug`: e.g. `_template`
   - `trial_id`: e.g. `t01` or `t02`
   - `output_tier`: `trial` (or `final` only after approving a trial)
4. Download artifact **`<slug>-<trial_id>-review`** straight into iOS Files/Photos. It contains:
   - `tXX-audit-sheet.png` — 3×2 pinch-zoomable TikTok safe-zone contact sheet (`showSafeZones: true`)
   - `tXX.mp4` (or `<slug>-final.mp4`) — Clean 1080×1920, 60fps, H.264 (`yuv420p`, `+faststart`, `showSafeZones: false`)

## Studio Architecture
- `AGENTS.md` & `.agents/` — Studio constitution, compliance rules, specialist agents, and reusable workflows.
- `src/engine/` — 100% UI-agnostic engine (`safeZones`, `SafeZoneGuide`, `timelineMath`, `MediaStage`, `AudioRig`).
- `src/styles/` — Swappable Style Kits (`_starter-blueprint`, `_starter-minimal`, `_starter-native-ugc`, plus any custom kits).
- `src/projects/<slug>/` — Product `brief.md`, shared `copy.ts`, `TRIAL_LOG.md`, and non-destructive `trials/tXX/` folders.
- `scripts/render-trial.mjs` — Shared local + CI render helper (`npm run render:trial -- --slug _template --trial t01 --comp TemplateT01`).