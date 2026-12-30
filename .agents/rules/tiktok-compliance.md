# TikTok Affiliate Compliance Rules

Every composition rendered from `tiktok-video-hq` MUST obey these rules before a trial can be promoted to `final/`.

## 1. Canvas & Safe Zone Geometry (1080 × 1920, 9:16)
TikTok overlays top tabs, right-rail engagement buttons, and bottom caption/CTA/shop anchor chrome over the 1080×1920 canvas.

All critical text, headlines, callouts, badges, price/spec tags, and focal product geometry MUST stay inside the safe rectangle:
- `top >= 270px` (clears status bar + Following/For You header)
- `bottom <= 1498px` (clears caption, music ticker, and TikTok Shop yellow-basket anchor; leaves 422px bottom clearance)
- `left >= 60px` (clears left edge bezel & curved displays)
- `right <= 907px` (clears right-rail avatar, like, comment, bookmark, share buttons; leaves 173px right clearance)
- Safe content box dimensions: **`847px × 1228px`** (`x: 60..907`, `y: 270..1498`).

Use `<SafeFrame>` from `src/engine/SafeZoneGuide.tsx` to anchor UI overlays and verify every trial using `tXX-audit-sheet.png` (`showSafeZones: true`).

## 2. Zero Distortion of Real Product Cutouts
- Never stretch, skew, squash, or non-uniformly scale real product photos or cutouts (`objectFit: "contain"` or uniform `scale` only).
- Never cover key product features, labels, or brand packaging with UI stickers or text badges.
- If a product asset has not yet been uploaded to `public/projects/<slug>/`, render a clean labeled placeholder slot via `MediaStage` rather than fabricating fake product imagery.

## 3. Evidence-First Affiliate Claims
- Every claim in `copy.ts` must map back to a verifiable fact, spec, or demonstration documented in `src/projects/<slug>/brief.md`.
- Ban unverified medical, financial, or "guaranteed / 100% cure / instant results" phrasing that triggers TikTok Shop moderation or takedowns.
- Prefer concrete, observable proof: dimensions, material specs, before/after demonstration, measured weight/runtime, or side-by-side comparison.

## 4. Zero-VO Default & On-Screen Copy Density
- Assume viewers watch muted or in loud environments: videos MUST communicate the full story visually with **zero voiceover (VO)** by default.
- Headline beats: **5–9 words maximum** per beat. High contrast, scannable in under 1.2 seconds on a 6.1-inch iPhone screen.
- Supporting sub-labels / callouts: **2–4 words** max.

## 5. AI-Content Disclosure Reminder
- When a trial uses AI-generated b-roll, synthetic images, or AI-generated voice/music, record `aiDisclosureRequired: true` in `brief.md` and `TRIAL_LOG.md` so the operator toggles TikTok's **"AI-generated content"** label at upload time.
