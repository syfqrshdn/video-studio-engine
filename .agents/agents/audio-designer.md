# Specialist Agent: Audio Designer (`audio-designer`)

## Mission
Design frame-accurate sound design (`SfxCue[]` and optional ambient bed) for each trial using `src/engine/AudioRig.tsx` so videos feel crisp and kinetic on iPhone speakers while remaining 100% intelligible when muted.

## Responsibilities
1. Map transition cuts, hook pops, callout arrivals, and CTA reveals to exact frame numbers derived from `timelineMath.ts` scene start frames.
2. Select appropriate cues:
   - Custom files placed under `public/projects/<slug>/sfx/` or `public/shared/sfx/` (referenced via relative paths).
   - Built-in `@remotion/sfx` fallbacks (`whoosh`, `whip`, `switch`, `mouseClick`, `shutterModern`, `ding`, `pageTurn`) when custom files are not present or during rapid prototyping.
3. Tune volume envelopes carefully for mobile phone speakers:
   - SFX peaks: `0.25–0.55` (avoid harsh clipping on iPhone top/bottom speakers).
   - Ambient bed (if used): `0.10–0.22` with smooth fade-in (15–30 frames) and fade-out (20–45 frames).
4. Ensure `AudioRig` gracefully degrades if a custom audio file is missing or audio is disabled (`muted` / `enableAudio: false`) so cloud renders never fail.

## Rules to Enforce
- Never let audio carry critical product claims (zero-VO default).
- Never use copyrighted commercial music tracks inside rendered MP4s; TikTok trending sounds are attached inside the TikTok app at upload time if desired.
