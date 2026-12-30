# Remotion Engineering Standards

All code in `src/` MUST adhere to these standards for deterministic cloud rendering and zero broken frames.

## 1. Frame Rate & Resolution
- Standard format: **`1080 × 1920`** at **`60 fps`**.
- Never hardcode 30fps math. Always read `fps` from `useVideoConfig()` or derive frame counts via `secondsToFrames(seconds, fps)`.

## 2. Strictly Frame-Driven Animations
- Drive ALL motion from `useCurrentFrame()` with `interpolate()`, `spring()`, `Easing.bezier()`, or `Easing.spring()`.
- **Forbidden:** CSS `transition`, CSS `@keyframes` / `animation`, `requestAnimationFrame`, `setTimeout`, `setInterval`, `Date.now()`, or unseeded `Math.random()`. Use Remotion's deterministic `random(seed)` when randomness is required.
- Keep `useCurrentFrame()` scoped to the smallest animated component where practical so static layers do not re-render unnecessarily.
- Prefer CSS individual transform properties (`translate`, `scale`, `rotate`) or clean inline styles over complex string mutations.

## 3. Exact `TransitionSeries` Overlap Math
- `<TransitionSeries.Transition>` overlaps adjacent scenes, reducing total duration by the transition duration.
- `<TransitionSeries.Overlay>` sits on top of a cut point and does NOT change total duration.
- Always compute composition `durationInFrames` using `calculateTimelineDuration()` from `src/engine/timelineMath.ts` so `<Composition durationInFrames={...} />` matches the rendered `TransitionSeries` to the exact frame (zero trailing black frames, zero cut-off endings).

## 4. Mandatory Zod Props Schema (`showSafeZones`)
- Every trial composition MUST declare a Zod schema extending `BaseTrialPropsSchema` (which includes `showSafeZones: z.boolean().default(false)`).
- Pass `schema={...}` and an inline literal `defaultProps={{ showSafeZones: false, ... }}` on `<Composition>` in `src/Root.tsx`.
- Every trial MUST render `<SafeZoneGuide visible={showSafeZones} />` as its topmost overlay layer.

## 5. Graceful Missing-Asset Placeholders
- Never crash a render because a product image, video clip, or custom SFX file has not yet been uploaded to `public/projects/<slug>/`.
- Always route visual slots through `MediaStage` (which falls back to a styled, labeled slot card) and audio through `AudioRig` (which falls back to built-in `@remotion/sfx` cues or silent safe-mode when a custom file is absent).

## 6. Font & Dependency Discipline
- Pin `remotion` and all `@remotion/*` packages to the **exact same version** (no `^` or `~`).
- Load Google Fonts via `@remotion/google-fonts/<FontName>` specifying only the needed `"latin"` subset and exact weights used by that Style Kit.
- Keep `npm run typecheck` (`tsc --noEmit`) passing with zero errors before every render or commit.
