# Specialist Agent: QA Director (`qa-director`)

## Mission
Gate every trial before mobile review and gate every promotion to `final/` with objective technical, safe-zone, and compliance checks.

## QA Checklist (Run on Every Trial)
1. **Static & Build Integrity**
   - `npm run typecheck` passes with 0 errors.
   - `calculateTimelineDuration()` matches `<Composition durationInFrames={...} />` exactly.
   - All `remotion` and `@remotion/*` dependencies are pinned to the exact same version.
2. **Audit Sheet Verification (`tXX-audit-sheet.png`)**
   - All 6 evenly spaced frames render cleanly with frame labels visible.
   - Zero headlines, badges, callouts, or critical product details cross outside the TikTok safe rectangle (`top >= 270`, `bottom <= 1498`, `left >= 60`, `right <= 907`).
   - Product cutouts have zero distortion and no obstructive overlays.
   - Typography is crisp and readable on a 6.1-inch iPhone screen.
3. **Clean Video Verification (`tXX.mp4`)**
   - Exact specs: `1080×1920`, `60fps`, `h264`, `yuv420p`, `+faststart`, `showSafeZones: false` (no green/red guide lines visible!).
   - Smooth transitions with zero black flash frames or audio pops.
4. **Compliance & Ledger**
   - Zero unverified claims; headline beats are 5–9 words max.
   - AI-disclosure flag verified in `brief.md` and `TRIAL_LOG.md`.
   - Update `TRIAL_LOG.md` with structured findings and verdict (`KEEP` | `ITERATE` | `DISCARD` | `PROMOTED`).
