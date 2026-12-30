---
name: new-style-kit
description: Create and register a new pluggable visual Style Kit in src/styles/<kit-id>/ implementing the StyleKit contract without touching src/engine/.
---

# Workflow: New Style Kit (`new-style-kit`)

Use this skill whenever a product or trial needs a fresh visual identity. Never hardcode visual styling inside `src/engine/`.

## Inputs
- `kit-id`: lowercase hyphenated ID (e.g. `luxury-cosmetics`, `kitchen-warmth`, `cyber-tech`).
- Target aesthetic, color palette, typography pairing, and motion personality.

## Steps
1. **Create `src/styles/<kit-id>/`** containing:
   - `tokens.ts` — Colors, spacing, radii, and `@remotion/google-fonts` font loaders (`weights` + `subsets: ["latin"]` strictly minimized).
   - `Backdrop.tsx` — Frame-driven background layer (1080×1920).
   - `HeadlineCard.tsx` — High-contrast mobile-legible headline beat card (stays inside `<SafeFrame>`).
   - `CalloutOverlay.tsx` — Spec/proof callout component (e.g. `@remotion/paths` lines, pills, or tags).
   - `MetricBadge.tsx` — Proof metric / rating / price-value badge.
   - `CtaCard.tsx` — Compliant end-screen call-to-action card inside `<SafeFrame>`.
   - `index.ts` — Exports the `StyleKit` object matching `StyleKit` in `src/engine/types.ts`.
2. **Register the kit** in `src/styles/registry.ts` under `STYLE_KIT_REGISTRY` and update `StyleKitId`.
3. **Verify safe zones & readability**:
   - All text and badges fit cleanly inside `847×1228` (`SafeFrame`).
   - Zero CSS `transition` or `animation`; 100% frame-driven via `useCurrentFrame()`.
4. Run `npm run typecheck` and test it in a new trial (`new-trial` skill).
