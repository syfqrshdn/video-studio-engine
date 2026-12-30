---
name: render-trial
description: Render a trial's 6-frame safe-zone 3x2 audit contact sheet and clean 1080x1920 60fps MP4 locally or via the 1-Tap GitHub Actions iPhone Cloud Renderer.
---

# Workflow: Render Trial (`render-trial`)

Produces both the mobile pinch-zoom audit sheet (`tXX-audit-sheet.png`) and the clean iPhone-ready MP4 (`tXX.mp4`).

## Option A: 1-Tap iPhone Cloud Render (GitHub Mobile App)
1. Open the `tiktok-video-hq` repo in **GitHub Mobile** (or iOS Safari).
2. Go to **Actions → Render Trial (iPhone Cloud Renderer) → Run workflow**.
3. Select the target branch and fill inputs:
   - `composition_id`: e.g. `TemplateT01`
   - `project_slug`: e.g. `_template`
   - `trial_id`: e.g. `t01`
   - `output_tier`: `trial` (use `final` ONLY after explicit approval via `promote-final`)
4. When complete, tap **Artifacts → `<slug>-<trial_id>-review`** to download and unzip into iOS Files/Photos.
5. Inspect `tXX-audit-sheet.png` first (pinch-zoom all 6 frames to verify TikTok safe-zone clearance), then watch `tXX.mp4`.

## Option B: Local / Devbox CLI Render
```bash
npm run render:trial -- --slug _template --trial t01 --comp TemplateT01
```

Outputs:
- `out/<slug>/trials/<trial_id>-audit-sheet.png` (3×2 grid, 6 evenly spaced frames, `showSafeZones: true`)
- `out/<slug>/trials/<trial_id>.mp4` (1080×1920, 60fps, H.264, `yuv420p`, `+faststart`, `showSafeZones: false`)

## After Review
Log safe-zone observations, mobile readability notes, and verdict (`KEEP` | `ITERATE` | `DISCARD`) in `src/projects/<slug>/TRIAL_LOG.md`.
