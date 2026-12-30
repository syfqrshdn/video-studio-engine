---
name: sort-inbox
description: Inspect bulk-uploaded files in public/inbox/, classify and cleanly rename them into public/projects/<slug>/{models,product,clips,keyframes,raw,sfx}/ (and public/shared/models/humans/ for Mixamo .fbx), auto-generate a 1-to-1 TRELLIS.2 .glb if missing on "build 3D video for <slug>", and report the exact old -> new filename mapping.
---

# Workflow: Sort Bulk-Upload Inbox & Auto-Generate 3D (`sort-inbox`)

Use this skill **whenever** the operator says `"sort inbox for <slug>"`, says `"build 3D video for <slug>"`, **or** starts any `new-product` or `new-trial` task.

This eliminates manual file renaming, nested folder uploads, and manual 3D modeling on iPhone: the operator drops raw photos, cutouts, `.glb` scans, `.fbx` human animations, `.mp4`/`.mov` hook clips, AI stills, screenshots, and audio into `public/inbox/`, and the agent sorts them cleanly (and triggers TRELLIS.2 `.glb` generation when needed).

## Inputs
- `slug`: Target product slug under `public/projects/<slug>/` (e.g. `atlas-lever-belt`).
- Existing asset expectations in `src/projects/<slug>/brief.md` and `src/projects/<slug>/timeline.ts` (if present).

## Steps
1. **Inspect `public/inbox/` first:**
   - List every file in `public/inbox/` (ignoring `.gitkeep`).
   - If `public/inbox/` only contains `.gitkeep`, report that the inbox is empty and proceed directly to Step 5 (3D model check).
   - For image files, visually inspect them (e.g. via `view_file`) so classification and naming match the actual visual content—never guess solely from cryptic iOS filenames like `IMG_4821.PNG`.
2. **Ensure target folders exist** under `public/projects/<slug>/` (and shared humans library):
   - `public/projects/<slug>/{models,product,clips,keyframes,raw,sfx}/`
   - `public/shared/models/humans/`
   - Preserve `.gitkeep` in each folder.
3. **Classify & cleanly rename every file:**
   - **Real 3D product models (`.glb` / `.gltf`)** → `public/projects/<slug>/models/`
     - Clean lowercase hyphenated names (e.g. `belt-10mm-red.glb`, `hero-product.glb`).
     - Consumed 1-to-1 by `<Product3DStage />` via `useGLTF` with original PBR textures intact.
   - **Transparent / isolated product photos (`.png` / `.webp`)** → `public/projects/<slug>/product/`
     - Clean lowercase hyphenated names matching `brief.md` / `timeline.ts` (e.g. `belt-10mm-red.png`, `belt-13mm-black.png`, `gear-bag.png`).
     - Preserve real file extensions without distorting or re-encoding transparent cutouts.
   - **Hook & B-roll video clips (`.mp4` / `.mov`)** → `public/projects/<slug>/clips/`
     - Clean lowercase hyphenated names (e.g. `hook-squat.mp4`, `demo-unbox.mov`) for seamless 0–2.5s visual hooks leading into `<Product3DStage />`.
   - **Reusable Mixamo wireframe human animations (`.fbx`)** → `public/shared/models/humans/`
     - Clean lowercase action names (e.g. `squat.fbx`, `deadlift.fbx`, `walking.fbx`) consumed by `<WireframeHuman />`.
   - **Text-free AI visuals / 3D stills / scene keyframes** → `public/projects/<slug>/keyframes/`
     - Clean lowercase hyphenated names matching storyboard beats (e.g. `squat-beltless.jpg`, `squat-belted.jpg`, `deadlift-belted.jpg`).
   - **Style inspo / product listing screenshots / reference grabs** → `public/projects/<slug>/raw/`
     - Note: `public/projects/*/raw/*` is gitignored (except `.gitkeep`) to keep Git history lightweight while keeping reference screenshots available locally during the session.
   - **Audio files (`.wav`, `.mp3`, `.m4a`, `.aac`, `.ogg`)** → `public/projects/<slug>/sfx/`
     - Clean lowercase hyphenated names matching `SfxCue` paths (e.g. `squat-wipe.wav`, `cta-chime.wav`).
4. **Move (NOT copy) out of `public/inbox/`:**
   - Use `git mv` (for tracked files moving to tracked folders) or `mv` + `git rm --cached` (for tracked files moving to gitignored `raw/`) so every sorted file leaves `public/inbox/`.
   - **Always keep `public/inbox/.gitkeep` intact** and never gitignore `public/inbox/`.
5. **Automated TRELLIS.2 `.glb` Check (for `"build 3D video for <slug>"`):**
   - Check whether `public/projects/<slug>/models/*.glb` exists.
   - If NO `.glb` exists yet and a clean product photo exists in `public/projects/<slug>/product/`:
     - Run `node scripts/image-to-3d.mjs --slug <slug>` (when `HF_TOKEN` is available locally), **OR**
     - Trigger the 1-tap GitHub Actions workflow `.github/workflows/generate-3d.yml` (`gh workflow run generate-3d.yml --ref <branch> -f project_slug=<slug>`) using `secrets.HF_TOKEN`, which generates and commits `public/projects/<slug>/models/<base-name>.glb` back to the branch automatically.
6. **1-to-1 Product Fidelity Audit Gate (Mandatory):**
   - Whenever a `.glb` is generated or used in a trial, ALWAYS render a 6-frame safe-zone audit sheet (`tXX-audit-sheet.png`) showing the 3D `.glb` spin so the operator can verify 1-to-1 visual accuracy against the TikTok Shop yellow basket on iPhone.
   - If the operator rejects the `.glb` mesh for any artifact, distortion, or mismatch: **immediately switch `<Product3DStage />` to the 2.5D real `.png` cutout fallback** (do not use the rejected `.glb`, and NEVER fabricate fake Three.js primitive shapes).
7. **Update product brief & report the exact `old -> new` mapping table** in your chat summary:

   ```markdown
   | Original (`public/inbox/`) | Sorted Destination | Category |
   | :--- | :--- | :--- |
   | `scan_01.glb` | `public/projects/<slug>/models/hero-product.glb` | Real 3D model (`.glb`) |
   | `IMG_1234.PNG` | `public/projects/<slug>/product/belt-10mm-red.png` | Product cutout |
   | `IMG_5501.MOV` | `public/projects/<slug>/clips/hook-demo.mov` | Hook video clip |
   | `Back_Squat.fbx` | `public/shared/models/humans/squat.fbx` | Shared wireframe human (`.fbx`) |
   ```
