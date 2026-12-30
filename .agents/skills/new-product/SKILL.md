---
name: new-product
description: Scaffold a new TikTok Affiliate product workspace under src/projects/<slug>/ and public/projects/<slug>/ with brief.md, copy.ts, TRIAL_LOG.md, and asset folders.
---

# Workflow: New Product Workspace (`new-product`)

Use this skill when starting a new TikTok Affiliate product in `tiktok-video-hq`.

## Inputs
- `slug`: lowercase hyphenated product slug (e.g. `portable-blender-pro`).
- Product facts, specs, target buyer pain point, and any uploaded assets.

## Steps
1. **Create asset directories** with `.gitkeep` markers:
   - `public/projects/<slug>/raw/.gitkeep` (git-ignored raw footage except `.gitkeep`)
   - `public/projects/<slug>/product/.gitkeep` (clean transparent PNG product cutouts)
   - `public/projects/<slug>/keyframes/.gitkeep` (high-res product stills)
   - `public/projects/<slug>/clips/.gitkeep` (trimmed/optimized video clips)
   - `public/projects/<slug>/sfx/.gitkeep` (optional product-specific sound effects)
2. **Create `src/projects/<slug>/brief.md`** following `.agents/agents/script-researcher.md`:
   - Product summary, buyer pain point, verifiable proof points, asset inventory, AI-disclosure status (`aiDisclosureRequired: true | false`).
3. **Create `src/projects/<slug>/copy.ts`**:
   - Export Zod-validated `CopyData` (`CopySchema` from `src/engine/types.ts`).
   - Enforce `.agents/rules/tiktok-compliance.md`: zero-VO default, 5–9 words max per headline beat, 2–4 words per callout, zero unverified claims.
4. **Create `src/projects/<slug>/TRIAL_LOG.md`**:
   - Initialize the permanent trial ledger table (Trial, Comp ID, Style Kit, Duration, Hypothesis, Verdict).
5. **Plan at least 2 contrasting Style Kits** for `t01` and `t02` (use `new-trial` skill next, or `new-style-kit` if a bespoke visual identity is needed).
6. Run `npm run typecheck` to verify the new product files compile cleanly.
