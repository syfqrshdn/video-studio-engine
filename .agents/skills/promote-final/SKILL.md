---
name: promote-final
description: Promote an operator-approved trial to the final output tier (out/<slug>/final/<slug>-final.mp4) after verifying QA and logging the verdict in TRIAL_LOG.md.
---

# Workflow: Promote Trial to Final (`promote-final`)

NEVER run this workflow without explicit approval of a specific trial ID (`tXX`) from the operator.

## Pre-Flight Gate
1. Confirm the operator explicitly named the winning trial (e.g. "Approve `t02` for final").
2. Confirm `tXX-audit-sheet.png` passed all 6 checkpoints under `.agents/rules/tiktok-compliance.md`:
   - All text/badges inside safe rectangle (`top >= 270`, `bottom <= 1498`, `left >= 60`, `right <= 907`).
   - Zero product cutout distortion or obstructed labels.
   - Evidence-first claims and 5–9 word headline limit respected.
   - AI-disclosure status confirmed in `brief.md`.
3. Run `npm run typecheck` and confirm 0 errors.

## Steps
1. **Update `src/projects/<slug>/TRIAL_LOG.md`**:
   - Mark the winning trial `tXX` as **`PROMOTED`** with date, winning Style Kit, and approval note.
   - Add an AI-disclosure reminder banner if `aiDisclosureRequired: true`.
2. **Trigger Final Render** (GitHub Mobile app or CLI):
   - GitHub Actions: Run **Render Trial (iPhone Cloud Renderer)** with `output_tier: final`, `project_slug: <slug>`, `trial_id: <tXX>`, `composition_id: <CompId>`.
   - Local CLI: `npm run render:trial -- --slug <slug> --trial <tXX> --comp <CompId> --tier final`
3. **Deliverable**:
   - Artifact `<slug>-<tXX>-review` contains `out/<slug>/final/<slug>-final.mp4` (`1080×1920`, `60fps`, H.264, `yuv420p`, `+faststart`, `showSafeZones: false`) plus its final `tXX-audit-sheet.png` verification record.
