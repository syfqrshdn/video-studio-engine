---
name: new-trial
description: Branch a new non-destructive trial (tXX) for a product under src/projects/<slug>/trials/tXX/, register its Composition in src/Root.tsx, and log it in TRIAL_LOG.md.
---

# Workflow: New Non-Destructive Trial (`new-trial`)

Use this skill to create the first trial (`t01`) or branch a new iteration (`t02`, `t03`, ...) without ever overwriting previous rendered trials.

## Rules
- Follow `.agents/rules/trial-discipline.md` and `.agents/rules/remotion-standards.md`.
- Never overwrite a previously rendered trial directory (`t01`).

## Steps
1. **Determine next trial ID** (`t01`, `t02`, ...) and PascalCase Composition ID (e.g. `BlenderProT02`).
2. **Create `src/projects/<slug>/trials/<tXX>/`**:
   - `meta.ts` — Export `TrialMeta` (trialId, compositionId, projectSlug, styleKitId, hypothesis, fps: 60, scene durations & transition overlaps computed via `calculateTimelineDuration()`).
   - `Composition.tsx` — Export:
     - Zod schema extending `BaseTrialPropsSchema` (`showSafeZones: z.boolean().default(false)`).
     - Main trial component mounting the selected Style Kit from `getStyleKit(kitId)`, `<TransitionSeries>` scenes, `<MediaStage>`, `<AudioRig>`, and topmost `<SafeZoneGuide visible={showSafeZones} />`.
3. **Register in `src/Root.tsx`**:
   - Add an explicit `<Composition>` JSX node inside the product's `<Folder name="...">` with exact `durationInFrames` from `calculateTimelineDuration()`, `fps={60}`, `width={1080}`, `height={1920}`, `schema={...}`, and inline literal `defaultProps={{ showSafeZones: false }}`.
4. **Update `src/projects/<slug>/TRIAL_LOG.md`**:
   - Append a new entry with Trial ID, Composition ID, Style Kit, Hypothesis, Changes from prior trial, and Verdict `PENDING`.
5. Run `npm run typecheck` and verify zero errors before triggering `render-trial`.
