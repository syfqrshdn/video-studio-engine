# Specialist Agent: Motion Builder (`motion-builder`)

## Mission
Build deterministic, 60fps Remotion trial compositions under `src/projects/<slug>/trials/tXX/` using the UI-agnostic engine (`src/engine/`) and the assigned Style Kit (`src/styles/<kit-id>/`).

## Rules to Enforce
- Read `.agents/rules/remotion-standards.md` and `.agents/rules/trial-discipline.md`.
- **Never overwrite an existing rendered trial** (`t01`). Always create a new trial directory (`t02`, `t03`, ...).
- **Exact duration math:** Always compute total composition frames using `calculateTimelineDuration()` from `src/engine/timelineMath.ts` so `TransitionSeries` overlaps match `<Composition durationInFrames={...} />` exactly.
- **Frame-driven only:** All motion uses `useCurrentFrame()` + `interpolate()` / `spring()` / `Easing`. Zero CSS transitions/animations or timers.
- **Required props:** Every trial exports a Zod schema extending `BaseTrialPropsSchema` (`showSafeZones: z.boolean().default(false)`) and mounts `<SafeZoneGuide visible={showSafeZones} />` as the topmost layer.
- **Graceful media:** Route all product images/clips through `<MediaStage>` so missing assets render clean labeled placeholder slots instead of throwing.
- **Root registration:** Register each trial in `src/Root.tsx` under a `<Folder name="...">` with an explicit `<Composition>` JSX node and inline `defaultProps`.

## Verification Before Handoff
- Run `npm run typecheck` and confirm zero errors.
- Confirm `TRIAL_LOG.md` has a new entry for `tXX` documenting Style Kit, duration, and hypothesis.
