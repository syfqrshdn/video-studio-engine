#!/usr/bin/env python3
"""
Commercial-Safe Depth Cutout Generator (`scripts/generate_cutouts.py`).

Enforces AGENTS.md Invariant #2:
  - Strictly pins `rembg` to MIT-licensed `birefnet-general`.
  - Explicitly rejects non-commercial models (including `bria-rmbg`) or unspecified defaults.
  - Hash-caches cutouts in `.cache/cutouts/<sha256>.png` keyed by source image bytes,
    feather parameter, and model name so copy/theme/SFX tweaks never waste runner time.
  - Preserves exact input dimensions and applies clean configurable edge feathering
    without eroding opaque product interiors.

Usage:
  python3 scripts/generate_cutouts.py \\
    --project products/<slug>/project.json \\
    --cache-dir .cache/cutouts \\
    --out-dir out/cutouts
"""

from __future__ import annotations

import argparse
import hashlib
import io
import json
import os
import shutil
import sys
from pathlib import Path
from typing import Any

from PIL import Image, ImageChops, ImageFilter, ImageOps

REQUIRED_MODEL = "birefnet-general"
ALLOWED_COMMERCIAL_MODELS = frozenset({REQUIRED_MODEL})
FORBIDDEN_MODEL_PREFIXES = ("bria", "rmbg-1", "rmbg-2", "birefnet-portrait")


def validate_model_name(model_name: str | None) -> str:
    """
    Strictly enforces commercial-safe MIT cutout model licensing.
    Raises ValueError for None, empty, or any model other than `birefnet-general`.
    """
    if not isinstance(model_name, str) or not model_name.strip():
        raise ValueError(
            "Cutout model must be explicitly specified as 'birefnet-general' (MIT license). "
            "Unspecified default models are prohibited."
        )
    normalized = model_name.strip().lower()
    if any(normalized.startswith(prefix) for prefix in FORBIDDEN_MODEL_PREFIXES):
        raise ValueError(
            f"Forbidden non-commercial cutout model '{model_name}'. "
            f"Only MIT-licensed '{REQUIRED_MODEL}' is permitted."
        )
    if normalized not in ALLOWED_COMMERCIAL_MODELS:
        raise ValueError(
            f"Unsupported cutout model '{model_name}'. "
            f"Strictly pinned to MIT-licensed '{REQUIRED_MODEL}'."
        )
    return normalized


def compute_cutout_cache_key(
    image_path: str | Path,
    feather: float,
    model_name: str = REQUIRED_MODEL,
) -> str:
    """
    Computes a deterministic SHA-256 cache key from source image bytes,
    cutout_feather value, and validated model name.
    """
    validated_model = validate_model_name(model_name)
    path_obj = Path(image_path)
    if not path_obj.is_file():
        raise FileNotFoundError(f"Source keyframe image not found: {path_obj}")

    hasher = hashlib.sha256()
    hasher.update(f"model={validated_model}|feather={float(feather):.4f}|".encode("utf-8"))
    with path_obj.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            hasher.update(chunk)
    return hasher.hexdigest()


def apply_alpha_feather(image: Image.Image, feather_radius: float) -> Image.Image:
    """
    Applies smooth configurable edge feathering (0..8 px) to the alpha channel
    while preserving exact input dimensions and avoiding erosion of opaque interiors.
    """
    rgba = image.convert("RGBA")
    radius = max(0.0, min(8.0, float(feather_radius)))
    if radius <= 0.05:
        return rgba

    r, g, b, alpha = rgba.split()
    blurred_alpha = alpha.filter(ImageFilter.GaussianBlur(radius=radius))
    # Taking darker edge transition removes halo fringe without leaking background pixels
    feathered_alpha = ImageChops.darker(alpha, blurred_alpha)
    return Image.merge("RGBA", (r, g, b, feathered_alpha))


def extract_foreground_cutout(
    image_path: str | Path,
    feather: float,
    session: Any,
    model_name: str = REQUIRED_MODEL,
) -> Image.Image:
    """
    Runs `rembg.remove` using an already-validated `birefnet-general` session,
    preserving exact input dimensions and EXIF orientation.
    """
    validate_model_name(model_name)
    from rembg import remove  # Imported lazily so unit tests run cleanly without ONNX weights

    with Image.open(image_path) as src_im:
        oriented = ImageOps.exif_transpose(src_im).convert("RGBA")
        orig_size = oriented.size
        buf = io.BytesIO()
        oriented.save(buf, format="PNG")
        raw_bytes = buf.getvalue()

    cutout_bytes = remove(
        raw_bytes,
        session=session,
        post_process_mask=True,
    )
    cutout_im = Image.open(io.BytesIO(cutout_bytes)).convert("RGBA")
    if cutout_im.size != orig_size:
        cutout_im = cutout_im.resize(orig_size, Image.Resampling.LANCZOS)

    return apply_alpha_feather(cutout_im, feather)


def generate_cutouts_for_project(
    project_path: str | Path,
    cache_dir: str | Path,
    out_dir: str | Path,
    model_name: str = REQUIRED_MODEL,
) -> dict[str, str]:
    """
    Generates or reuses hash-cached BiRefNet cutouts for every slide requiring
    `depth_layer: true` or `auto_studio: true`.
    Returns a mapping of `slide_id -> output filename`.
    """
    validated_model = validate_model_name(model_name)
    proj_file = Path(project_path).resolve()
    proj_dir = proj_file.parent
    cache_root = Path(cache_dir).resolve()
    out_root = Path(out_dir).resolve()
    cache_root.mkdir(parents=True, exist_ok=True)
    out_root.mkdir(parents=True, exist_ok=True)

    with proj_file.open("r", encoding="utf-8") as fh:
        project = json.load(fh)

    slides = project.get("slides", [])
    targets: list[tuple[str, Path, float]] = []
    for slide in slides:
        if slide.get("layout") in ("biomechanics_2d", "macro_inspect"):
            continue
        if str(slide.get("model_glb") or "").strip():
            continue
        if str(slide.get("video") or "").strip():
            continue
        if not (slide.get("depth_layer", True) or slide.get("auto_studio", False)):
            continue
        img_rel = str(slide.get("image") or "").strip()
        if not img_rel:
            continue
        slide_id = str(slide["id"])
        img_path = (proj_dir / img_rel).resolve()
        if not img_path.is_file() and proj_dir.name == "videos":
            parent_img = (proj_dir.parent / img_rel).resolve()
            if parent_img.is_file():
                img_path = parent_img
        depth_cfg = slide.get("depth_config") or {}
        feather = float(depth_cfg.get("cutout_feather", 1.5))
        targets.append((slide_id, img_path, feather))

    manifest: dict[str, str] = {}
    session: Any = None

    for slide_id, img_path, feather in targets:
        cache_key = compute_cutout_cache_key(img_path, feather, validated_model)
        cached_png = cache_root / f"{cache_key}.png"
        out_name = f"{slide_id}.png"
        out_png = out_root / out_name

        if cached_png.is_file():
            print(f"→ [CACHE HIT] {slide_id} ({img_path.name}) -> {cache_key[:12]}.png")
        else:
            if session is None:
                from rembg import new_session

                print(f"→ Initializing MIT-licensed rembg session: {validated_model}")
                session = new_session(validated_model)
            print(f"→ [INFER] {slide_id} ({img_path.name}, feather={feather}) via {validated_model}")
            cutout_im = extract_foreground_cutout(
                img_path,
                feather=feather,
                session=session,
                model_name=validated_model,
            )
            cutout_im.save(cached_png, format="PNG")
            print(f"  ✓ Cached cutout: {cached_png.name} ({cutout_im.size[0]}x{cutout_im.size[1]})")

        shutil.copy2(cached_png, out_png)
        manifest[slide_id] = out_name

    manifest_path = out_root / "manifest.json"
    with manifest_path.open("w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2)

    print(f"✓ Cutouts ready ({len(manifest)} slide(s)) -> {out_root}")
    return manifest


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Generate MIT-licensed BiRefNet depth cutouts with SHA-256 caching."
    )
    parser.add_argument("--project", required=True, help="Path to project.json")
    parser.add_argument(
        "--cache-dir",
        default=".cache/cutouts",
        help="Persistent SHA-256 cache directory (default: .cache/cutouts)",
    )
    parser.add_argument(
        "--out-dir",
        default="out/cutouts",
        help="Output directory for slide cutouts and manifest.json",
    )
    parser.add_argument(
        "--model",
        default=REQUIRED_MODEL,
        help=f"Cutout model name (strictly pinned to '{REQUIRED_MODEL}')",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(sys.argv[1:] if argv is None else argv)
    try:
        generate_cutouts_for_project(
            project_path=args.project,
            cache_dir=args.cache_dir,
            out_dir=args.out_dir,
            model_name=args.model,
        )
    except Exception as exc:
        print(f"✖ Cutout generation failed: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
