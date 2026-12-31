# `video-studio-engine` (v1.0.0)

Public, reusable **60fps TikTok Shop product-launch video engine** and **iPhone/iPad Web Studio PWA** powered by Remotion 4, MIT-licensed BiRefNet depth cutouts, deterministic procedural SFX synthesis, and FFmpeg `-14 LUFS` mastering.

---

## Core Architecture

- **100% Pixel-Exact Product Fidelity:** Untouched lossless 9:16 keyframes, bounded 3D camera tilt (`<= 4 deg`), and rack-focus settling to `0px` blur so stitching, suede grain, and logos remain sharp.
- **Commercial-Safe Cutouts Only:** Python `scripts/generate_cutouts.py` strictly enforces MIT-licensed `birefnet-general` with SHA-256 hash caching.
- **Shared Core Parity:** The iPhone/iPad Web Studio PWA (`@remotion/player`) executes the exact same `src/remotion/`, `src/themes/`, `src/presets/`, and `src/audio/` modules used by the headless GitHub Actions renderer.
- **Zero External Audio Assets:** Deterministic 48kHz 16-bit stereo PCM SFX synthesizer (`sub_hit`, `metallic_snap`, `ui_tick`, `whoosh`, `riser`, `chime`, `none`) mastered to `-14 LUFS` / `-1.0 dBTP` with an automatic silent-track guard.
- **Raw Direct-Download MP4 Releases:** Publishes raw H.264 High `yuv420p` `+faststart` `.mp4` files directly on GitHub Releases (no ZIP archives) for 1-tap saving to iPhone Photos.

---

## Quick Start

```bash
npm install
npm run typecheck
npm test
pytest -v
npm run build:studio
npm run smoke:render
```

Run the mobile Web Studio locally:

```bash
npm run dev:studio
```

---

## Consuming via Smart Track (`@v1`) from a Product Vault (`tiktok-video-hq`)

Add `.github/workflows/render.yml` inside your lightweight Product Vault repo:

```yaml
name: Render TikTok Shop Product

on:
  push:
    branches: [main]
    paths:
      - "products/**"
  workflow_dispatch:
    inputs:
      product_slug:
        description: "Product slug under products/ (blank = auto-detect)"
        required: false
        type: string
      render_mode_override:
        description: "Optional override: draft | final"
        required: false
        type: string

permissions:
  contents: write

jobs:
  render:
    uses: syfqrshdn/video-studio-engine/.github/workflows/render-product.yml@v1
    with:
      product_slug: ${{ inputs.product_slug }}
      render_mode_override: ${{ inputs.render_mode_override }}
      engine_ref: "v1"
```

---

## Smart Track Release Tagging

After verifying `npm run audit` and `pytest` on `main`:

```bash
git tag -a v1.0.0 -m "Release video-studio-engine v1.0.0"
git tag -f v1 v1.0.0
git push origin v1.0.0
git push -f origin v1
```

See [docs/PRODUCT_SCHEMA.md](docs/PRODUCT_SCHEMA.md) for the complete `project.json` v1 specification and [AGENTS.md](AGENTS.md) for all engineering invariants.
