# TikTok Affiliate Video Making HQ — Studio Constitution (`AGENTS.md`)

This repository (`tiktok-video-hq`) is a permanent, **100% iPhone-operable** studio for producing TikTok Affiliate videos with Remotion and GitHub Actions.

The operator has **no local desktop IDE** and **no local Video Annotator Sidecar**. Every workflow—briefing, branching trials, triggering cloud renders, auditing safe zones, and downloading final MP4s—must work end-to-end from an iPhone (GitHub Mobile app + iOS Safari/Files).

---

## Core Architectural Principles

### 1. UI-Agnostic Engine (`src/engine/`)
`src/engine/` contains strictly reusable, theme-free primitives:
- `types.ts` — Shared contracts (`StyleKit`, `CopySchema`, `TrialMeta`, `SfxCue`, `MediaSlotSpec`).
- `safeZones.ts` & `SafeZoneGuide.tsx` — Exact TikTok 9:16 safe-zone geometry (`top >= 270`, `bottom <= 1498`, `left >= 60`, `right <= 907`) and `<SafeFrame>`.
- `timelineMath.ts` — Exact `TransitionSeries` duration & overlap calculator.
- `MediaStage.tsx` — Aspect-ratio-preserving product/media stage with slow pan/zoom and graceful missing-asset placeholders.
- `Product3DStage.tsx` — Reusable deterministic `@remotion/three` 3D stage with 4 studio themes (`cad-blueprint`, `luxury-dark`, `clean-studio`, `warm-lifestyle`), real `.glb` scans (`useGLTF`), and 2.5D real `.png` cutout planes.
- `UniversalProductVideo.tsx` — Data-driven master composition driven 100% by `public/projects/<slug>/project.json` with dynamic `calculateMetadata`, optional `hookClip`, `<WireframeHuman />` overlay, 4 camera presets, and fail-safe auto-BGM (`-18dB`) & SFX from `public/shared/audio/`.
- `WireframeHuman.tsx` — Reusable Mixamo `.fbx` (`public/shared/models/humans/`) glowing cyan/white wireframe human figure with deterministic `useCurrentFrame()` animation playback and anatomical highlight rings (core, lower back, hips, knees, shoulders, neck).
- `AudioRig.tsx` — Frame-accurate SFX and ambient bed rig with `@remotion/sfx` fallbacks and loop fade-in/out envelopes.

**Rule:** Never hardcode colors, fonts, shadows, card styles, or layout identities inside `src/engine/`.

### 2. Swappable Style Kits (`src/styles/<kit-id>/`)
Visual identity is never fixed. All typography, color palettes, motion language, callouts, badges, cards, and backgrounds live in pluggable **Style Kits** under `src/styles/<kit-id>/` and are registered in `src/styles/registry.ts`.

Starter kits included at bootstrap:
- `_starter-blueprint` — Dark navy CAD grid, hairline `@remotion/paths` L-callouts, monospace tags, telemetry rings.
- `_starter-minimal` — Warm-white editorial layout, bold grotesk typography, tilted cards, accent highlighter swipe.
- `_starter-native-ugc` — Dark blurred backdrop, native TikTok pill captions, split-screen comparison frame, bold badges.

Any product or trial may reuse a kit, fork a kit, or create a brand-new Style Kit tailored to the product niche.

### 3. Multi-Trial Non-Destructive Iteration (`src/projects/<slug>/`)
Every product lives in `src/projects/<slug>/` with:
- `brief.md` — Product facts, target audience, evidence/claims, raw asset inventory, compliance notes.
- `copy.ts` — Structured, Zod-validated copy shared across trials (or overridden per trial for hook A/B tests).
- `TRIAL_LOG.md` — Permanent ledger recording every trial's Style Kit, hypothesis, audit sheet notes, mobile review feedback, and verdict (`KEEP` / `ITERATE` / `DISCARD` / `PROMOTED`).
- `trials/t01/`, `trials/t02/`, ... — Isolated, non-destructive trial compositions (`<Slug>T01`, `<Slug>T02`, ...).

**Rule:** Never overwrite a previously rendered trial (`t01`) when testing a new UI, hook, or pacing. Always branch a new trial (`t02`, `t03`, ...) and log it in `TRIAL_LOG.md`. Nothing is rendered to `out/<slug>/final/` until the operator explicitly approves a winning trial.

### 4. Mobile-First Audit Sheet Review Loop
Because review happens on an iPhone screen:
1. Every trial exposes a Zod-validated `showSafeZones: z.boolean().default(false)` prop.
2. GitHub Actions `render-trial.yml` accepts `project_slug` and `render_mode` (`audit-sheet` for a fast 6-frame safe-zone check, or `full-mp4` for both `tXX-audit-sheet.png` and clean `1080×1920`, `60fps`, H.264 `yuv420p` `+faststart` MP4) so the operator can render directly from the GitHub iPhone app using **0 Antigravity tokens**.

### 5. Single Bulk-Upload Dropzone (`public/inbox/`) & Automated TRELLIS.2 3D Pipeline
To eliminate tedious iPhone file renaming, nested folder uploads, and manual 3D modeling, the studio provides one universal tracked dropzone: `public/inbox/` (never gitignored; preserve `public/inbox/.gitkeep`).
- Whenever the operator says **"sort inbox for `<slug>`"**, **"build 3D video for `<slug>`"**, or starts a new product/trial:
  1. **Always inspect and sort all files in `public/inbox/` first** (following `.agents/skills/sort-inbox/SKILL.md`):
     - Real 3D product scans (`.glb` / `.gltf`) → `public/projects/<slug>/models/` (renamed cleanly, e.g. `belt-10mm-red.glb`)
     - Transparent/isolated product photos → `public/projects/<slug>/product/` (cleaned cutouts auto-saved to `product/clean/` via `scripts/clean-image.mjs`)
     - Hook & B-roll video clips (`.mp4` / `.mov`) → `public/projects/<slug>/clips/` (renamed cleanly, e.g. `hook-squat.mp4`)
     - Reusable Mixamo human animations (`.fbx`) → `public/shared/models/humans/` (renamed cleanly, e.g. `squat.fbx`, `deadlift.fbx`, `walking.fbx`)
     - Text-free AI visuals / 3D stills → `public/projects/<slug>/keyframes/` (renamed cleanly, e.g. `squat-beltless.jpg`, `deadlift-belted.jpg`)
     - Style inspo / listing screenshots → `public/projects/<slug>/raw/`
     - Audio files → `public/projects/<slug>/sfx/` (or shared BGM/SFX under `public/shared/audio/{bgm,sfx}/`)
  2. **Move (not copy)** sorted files out of `public/inbox/` so `public/inbox/` stays clean for the next batch, keeping `public/inbox/.gitkeep` intact.
  3. **Log the exact `old → new` filename mapping** in the chat summary so the operator can verify nothing was mislabeled.
  4. **Auto-clean & generate `.glb` if missing:** For `"build 3D video for <slug>"`, check if `public/projects/<slug>/models/*.glb` exists. If not, run `scripts/image-to-3d.mjs --slug <slug>` (which automatically runs `scripts/clean-image.mjs` first) or trigger `.github/workflows/generate-3d.yml` with `secrets.HF_TOKEN`.

### 6. 1-to-1 Product Fidelity Law (Permanent Studio Law)
- **Exact yellow-basket accuracy only:** Every video MUST display the exact product sold in the TikTok Shop yellow basket—either a real 3D `.glb` scan (auto-generated via `microsoft/TRELLIS.2` into `public/projects/<slug>/models/`) OR the real transparent product `.png` cutout (`public/projects/<slug>/product/` or `product/clean/`) mounted inside `<Product3DStage />` or `<MediaStage />`.
- **Mandatory 3D spin audit & immediate 2.5D fallback:** Whenever a `.glb` is generated or used, ALWAYS render a 6-frame audit sheet showing the 3D `.glb` spin so the operator can verify 1-to-1 visual accuracy against the yellow basket on iPhone. If the operator rejects the `.glb` mesh for any artifact or mismatch, **immediately switch `<Product3DStage />` to the 2.5D real `.png` cutout fallback**—NEVER fall back to fake primitive shapes.
- **Forbidden:** NEVER fabricate, fake, or approximate a sellable product out of Three.js primitive shapes (cylinders, boxes, toruses, spheres). Procedural 3D geometry is strictly limited to studio background grids, light rings, arrows, anatomical highlight rings, and UI accents.
- **Zero-VO, hook-first structure:** Never rely on voiceover. Lead with a strong **0–2.5s visual hook**, follow with educational soft-selling, and keep on-screen text tight (**5–8 words max per beat**) strictly inside the TikTok safe zone (no text in bottom 25% or right 15% UI zones).
- **Modular 15–30s hybrid timelines:** Every product timeline should seamlessly support opening with an uploaded `.mp4`/`.mov` hook clip (`public/projects/<slug>/clips/`) or `<WireframeHuman />` biomechanics visual and transitioning cleanly into `<Product3DStage />` for the real 1-to-1 product reveal, specs, and CTA.

### 7. Low-Token Law (Permanent Studio Law)
- **NEVER write new `.tsx` files for individual products.** The studio runs on the single reusable, data-driven master composition [`UniversalProductVideo`](src/engine/UniversalProductVideo.tsx).
- To launch or iterate on ANY new product:
  1. Sort bulk-uploaded files from `public/inbox/` into `public/projects/<slug>/`.
  2. Create or edit **`public/projects/<slug>/project.json`** (validated by `UniversalProjectSchema` in `src/engine/types.ts`).
  3. Trigger `.github/workflows/generate-3d.yml` (to auto-clean cutouts and generate `.glb`) and `.github/workflows/render-trial.yml` (`render_mode: audit-sheet` → `full-mp4`) directly from the GitHub iPhone app at **0 Antigravity tokens**.

---

## Delegation Roles (`.agents/agents/`)

When executing complex video tasks, delegate or adopt the specialized lenses defined in `.agents/agents/`:
1. **`script-researcher.md`** — Converts product info into evidence-first `brief.md` and tight zero-VO `copy.ts` (5–9 words max per beat).
2. **`style-director.md`** — Selects or designs a bespoke Style Kit (`src/styles/<kit-id>/`) matched to the product category and hook psychology.
3. **`motion-builder.md`** — Implements 60fps frame-driven Remotion scenes, `TransitionSeries` timing math, and trial compositions.
4. **`audio-designer.md`** — Designs frame-accurate `SfxCue` maps and ambient beds using `AudioRig` without overpowering mobile speakers.
5. **`qa-director.md`** — Runs `typecheck`, verifies safe-zone compliance across the 6-frame audit sheet, checks product cutout integrity, and records structured verdicts in `TRIAL_LOG.md`.

---

## Reusable Workflows (`.agents/skills/`)

Follow the runbooks in `.agents/skills/` for routine studio operations:
- `sort-inbox` — Classify, cleanly rename, and move bulk-uploaded iPhone files from `public/inbox/` into `public/projects/<slug>/`.
- `new-product` — Scaffold a new product workspace (`src/projects/<slug>/` + `public/projects/<slug>/`).
- `new-style-kit` — Create and register a new visual Style Kit in `src/styles/`.
- `new-trial` — Branch a new non-destructive trial (`tXX`) and register its `<Composition>`.
- `render-trial` — Run local or cloud renders producing the 3×2 audit sheet and clean MP4.
- `promote-final` — Lock an approved trial into the `final` output tier and update `TRIAL_LOG.md`.

---

## Mandatory Rules (`.agents/rules/`)

Always enforce all three rule sets in `.agents/rules/`:
- `tiktok-compliance.md`
- `remotion-standards.md`
- `trial-discipline.md`
