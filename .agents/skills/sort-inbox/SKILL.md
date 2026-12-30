---
name: sort-inbox
description: Inspect bulk-uploaded files in public/inbox/, classify and cleanly rename them into public/projects/<slug>/{product,keyframes,raw,sfx}/, move them out of public/inbox/ while keeping .gitkeep intact, and report the exact old -> new filename mapping.
---

# Workflow: Sort Bulk-Upload Inbox (`sort-inbox`)

Use this skill **whenever** the operator says `"sort inbox for <slug>"` **or** at the start of any `new-product` or `new-trial` task.

This eliminates manual file renaming and nested folder uploads on iPhone: the operator drops raw photos, cutouts, AI stills, screenshots, and audio into `public/inbox/`, and the agent sorts them cleanly.

## Inputs
- `slug`: Target product slug under `public/projects/<slug>/` (e.g. `atlas-lever-belt`).
- Existing asset expectations in `src/projects/<slug>/brief.md` and `src/projects/<slug>/timeline.ts` (if present).

## Steps
1. **Inspect `public/inbox/` first:**
   - List every file in `public/inbox/` (ignoring `.gitkeep`).
   - If `public/inbox/` only contains `.gitkeep`, report that the inbox is empty and proceed.
   - For image files, visually inspect them (e.g. via `view_file`) so classification and naming match the actual visual content—never guess solely from cryptic iOS filenames like `IMG_4821.PNG`.
2. **Ensure target folders exist** under `public/projects/<slug>/`:
   - `product/`, `keyframes/`, `raw/`, `clips/`, `sfx/` (preserving `.gitkeep` in each).
3. **Classify & cleanly rename every file** into its target folder under `public/projects/<slug>/`:
   - **Transparent / isolated product photos** → `public/projects/<slug>/product/`
     - Use clean lowercase hyphenated names matching `brief.md` / `timeline.ts` (e.g. `belt-10mm-red.png`, `belt-13mm-black.png`, `gear-bag.png`).
     - Preserve real file extensions (`.png`, `.webp`, `.jpg`) without distorting or re-encoding transparent cutouts.
   - **Text-free AI visuals / 3D stills / scene keyframes** → `public/projects/<slug>/keyframes/`
     - Use clean lowercase hyphenated names matching the storyboard beats (e.g. `squat-beltless.jpg`, `squat-belted.jpg`, `deadlift-belted.jpg`).
   - **Style inspo / product listing screenshots / reference grabs** → `public/projects/<slug>/raw/`
     - Note: `public/projects/*/raw/*` is gitignored (except `.gitkeep`) to keep Git history lightweight while keeping reference screenshots available locally during the session.
   - **Audio files** (`.wav`, `.mp3`, `.m4a`, `.aac`, `.ogg`) → `public/projects/<slug>/sfx/`
     - Use clean lowercase hyphenated names matching `SfxCue` paths (e.g. `squat-wipe.wav`, `cta-chime.wav`).
   - *(If trimmed B-roll `.mp4`/`.mov` video clips appear, route to `public/projects/<slug>/clips/`.)*
4. **Move (NOT copy) out of `public/inbox/`:**
   - Use `mv` (or `git mv` for already-tracked files) so every sorted file leaves `public/inbox/`.
   - **Always keep `public/inbox/.gitkeep` intact** and never gitignore `public/inbox/`.
5. **Update product brief & code references if needed:**
   - Sync `src/projects/<slug>/brief.md` asset inventory status (mark uploaded assets as present).
   - If a cleanly named asset has a different extension than an existing placeholder path (e.g. `.png` vs `.jpg`), update `timeline.ts` / `Composition.tsx` to match and verify `npm run typecheck`.
6. **Report the exact `old -> new` mapping table** in your chat summary so the operator can verify at a glance on iPhone that nothing was mislabeled:

   ```markdown
   | Original (`public/inbox/`) | Sorted Destination | Category |
   | :--- | :--- | :--- |
   | `IMG_1234.PNG` | `public/projects/<slug>/product/belt-10mm-red.png` | Product cutout |
   | `IMG_1235.JPG` | `public/projects/<slug>/keyframes/squat-belted.jpg` | Keyframe |
   ```
