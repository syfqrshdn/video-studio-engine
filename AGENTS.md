# AGENTS.md — `video-studio-engine` Engineering Constitution

This repository (`video-studio-engine`) is the reusable, public 60fps TikTok Shop product-launch video engine and iPhone/iPad Web Studio PWA. It is consumed via Smart Track (`@v1`) by lightweight Product Vault repositories (starting with `tiktok-video-hq`).

Every contributor and AI agent working in this repository must strictly uphold the invariants below.

---

## 1. Non-Negotiable Core Invariants

1. **100% Pixel-Exact Product Fidelity:**
   - Never run generative AI, mesh reconstruction, upscalers, or aggressive warping over product keyframes.
   - Product details (stitching, leather/suede grain, debossed logos, hardware finish) must remain sharp and true to the real physical product.
   - 3D camera tilt (`rotateX` / `rotateY`) must stay strictly bounded (`<= 4 deg`) and rack-focus reveals must always settle cleanly to `0px` blur on the product.
2. **Commercial-Safe Cutout Licensing Only:**
   - Depth-layer foreground extraction via `rembg` MUST explicitly specify `birefnet-general` (MIT license).
   - Non-commercial models (including `bria-rmbg` or default unspecified models that could resolve to restricted weights) are strictly prohibited and must be blocked by automated tests.
   - Cutouts must be hash-cached (SHA-256 of source image + feather parameter) so text, theme, or SFX tweaks never waste runner time re-running inference.
3. **Strict TikTok Shop Safe Zones & 100% Faceless Output:**
   - Never render channel handles, watermarks, or branding overlays unless explicitly added in a future major schema version.
   - All text, badges, callout cards, spec pills, comparison columns, and closing CTAs must remain inside the validated 1080x1920 safe zone:
     - Top clearance: `y >= 220`
     - Right clearance: `x <= 910` (for `y` between `680` and `1580`)
     - Bottom clearance: `y <= 1460` (preserving room for captions and the bottom-left *beg kuning* yellow basket card)
4. **Shared Component Parity (Studio == Cloud MP4):**
   - The iPhone/iPad Web Studio PWA (`@remotion/player`) and the headless GitHub Actions renderer MUST execute the exact same Remotion components, theme resolvers, grid zones, safe-zone rules, and procedural SFX definitions from `src/`.
   - Never duplicate layout or animation logic between `studio/` and `src/remotion/`.
5. **Zero External Copyrighted Audio Assets:**
   - All v1 SFX (`sub_hit`, `metallic_snap`, `ui_tick`, `whoosh`, `riser`, `chime`, `none`) must be synthesized deterministically in TypeScript (`src/audio/sfxSynthesizer.ts`).
   - Mastered renders must target `-14 LUFS` / `-1.0 dBTP` via FFmpeg, with an explicit silent-track guard when a variant uses only `none`.
6. **Raw Direct-Download MP4 Releases:**
   - GitHub Releases published by `render-product.yml` MUST attach raw `.mp4` files directly (never `.zip` bundles) encoded as H.264 `yuv420p` with `-movflags +faststart` for instant iPhone/iPad playback and one-tap saving to Photos.
7. **Mobile-First iOS / iPadOS PWA Discipline:**
   - Every Studio UI control must be touch-friendly (`>= 44px` tap targets), respect `env(safe-area-inset-*)`, avoid hover-only interactions, and never overflow horizontally on a 375px iPhone viewport.
   - GitHub PATs must remain strictly local (`localStorage`), never logged, never committed, and never transmitted to any third-party host outside `api.github.com`.
   - Web Studio pushes must use a single atomic Git Data API commit (one push = one Actions trigger).
   - Vite builds must keep relative paths (`base: './'`) so GitHub Pages works cleanly under any repository slug.

---

## 2. Smart Track (`@v1`) Versioning Contract

Product Vaults (`tiktok-video-hq`) pin to `@v1`:
- **Backward compatibility within `v1`:** Never break existing `project.json` v1 files, rename existing theme/layout/SFX/grid-zone keys, or remove inputs from `.github/workflows/render-product.yml`.
- **Additive upgrades only on `@v1`:** New themes, SFX presets, slide layouts, cinema effects, optional schema fields (always with safe defaults), and future voiceover hooks are welcome on `v1.x.x`.
- **Release tagging:** Every verified release on `main` gets an immutable semver tag (`v1.x.y`) and force-updates the moving major tag (`v1`) to point to that commit. Breaking schema or workflow changes require `@v2`.

---

## 3. Repository Map

- `src/schema/` — Zod `project.json` v1 schema, defaults, and variant expander.
- `src/presets/` — Safe-zone bounds, 9 Grid Preset Zones, and motion presets (`sleek_tech`, `punchy_tiktok`, `clean_camera`).
- `src/themes/` — 4 built-in themes (`dark_blueprint`, `clean_light`, `stealth_matte`, `high_energy`) + override merger.
- `src/audio/` — Pure TypeScript procedural SFX synthesizer and WAV timeline builder.
- `src/remotion/` — Shared 60fps compositions, `DepthStage`, `CinemaFX`, and all 5 modular slide layouts (`hero_hook`, `callout_pointers`, `comparison_split`, `spec_pills`, `outro`).
- `scripts/` — `generate_cutouts.py` (BiRefNet + SHA-256 cache) and `render_variant.ts` (Remotion + FFmpeg `-14 LUFS` master).
- `studio/` — iPhone/iPad Web Studio PWA (`@remotion/player`, live safe-zone overlay, atomic GitHub pusher, live Actions/Releases tracker).
- `.github/workflows/` — `render-product.yml` (reusable parallel matrix workflow), `deploy-studio.yml` (GitHub Pages), `ci.yml` (tests + smoke render).
- `tests/` — Vitest TypeScript suite and pytest Python cutout guardrails.
- `fixtures/sample-product/` — Deterministic offline test fixture for CI smoke renders and Studio demo mode.

---

## 4. Mandatory Pre-Push Audit Checklist

Never push or tag a release until ALL checks below pass cleanly:

1. `npm run typecheck` — Zero TypeScript errors across `src/`, `scripts/`, and `studio/`.
2. `npm test` — All Vitest unit tests pass (schema, themes, safe zones, grid zones, SFX synthesis, variant matrix).
3. `pytest` — All Python cutout tests pass (including the `birefnet-general` commercial-license guard and SHA-256 cache determinism).
4. `npm run build:studio` — Production PWA bundle builds cleanly with zero warnings about broken relative paths.
5. `npm run smoke:render` — End-to-end Remotion + FFmpeg render produces a valid H.264 `yuv420p` MP4 verified by `ffprobe`.
6. **Workflow YAML Integrity:** Confirm `.github/workflows/render-product.yml` preserves all `workflow_call` input names and parallel matrix job outputs expected by `tiktok-video-hq`.
