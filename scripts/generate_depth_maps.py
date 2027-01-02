#!/usr/bin/env python3
"""
CPU-Friendly 2.5D Depth Map Generator (`scripts/generate_depth_maps.py`).

Generates grayscale 8-bit or 16-bit PNG depth maps using Depth Anything V2 Small
(`depth-anything/Depth-Anything-V2-Small-hf`, Apache 2.0 license) strictly for
slides where `type === "stage_3d"` (or `layout === "stage_3d"`).

Features:
  - Skips all 2D slides cleanly (zero ML imports if no `stage_3d` slides exist).
  - Deterministic SHA-256 cache keyed by source image bytes, model ID, and bit depth.
  - Preserves EXIF orientation and exact output dimensions.
  - Writes temporary depth maps only to `--out-dir` (never committed to git).

Usage:
  python3 scripts/generate_depth_maps.py \
    --project products/<slug>/project.json \
    --cache-dir .cache/depth_maps \
    --out-dir out/depth_maps
"""

from __future__ import annotations

import argparse
from array import array
import hashlib
import json
import shutil
import sys
from pathlib import Path
from typing import Any, Callable

from PIL import Image, ImageFilter, ImageOps

REQUIRED_DEPTH_MODEL = "depth-anything/Depth-Anything-V2-Small-hf"
ALLOWED_DEPTH_MODELS = frozenset({REQUIRED_DEPTH_MODEL})
ALLOWED_BIT_DEPTHS = frozenset({8, 16})


def validate_depth_model_name(model_name: str | None) -> str:
    """
    Validates that the depth model is explicitly pinned to Apache-2.0
    `depth-anything/Depth-Anything-V2-Small-hf`.
    """
    if not isinstance(model_name, str) or not model_name.strip():
        raise ValueError(
            f"Depth model must be explicitly specified as '{REQUIRED_DEPTH_MODEL}'."
        )
    cleaned = model_name.strip()
    if cleaned not in ALLOWED_DEPTH_MODELS:
        raise ValueError(
            f"Unsupported depth model '{model_name}'. "
            f"Strictly pinned to CPU-friendly '{REQUIRED_DEPTH_MODEL}'."
        )
    return cleaned


def is_stage_3d_slide(slide: dict[str, Any]) -> bool:
    """
    Returns True strictly for `stage_3d` slides (`type == "stage_3d"` or `layout == "stage_3d"`).
    All existing 2D slide layouts return False so depth inference never runs unnecessarily.
    """
    return slide.get("type") == "stage_3d" or slide.get("layout") == "stage_3d"


def compute_depth_cache_key(
    image_path: str | Path,
    model_name: str = REQUIRED_DEPTH_MODEL,
    bit_depth: int = 8,
) -> str:
    """
    Computes a deterministic SHA-256 cache key from source image bytes,
    validated model ID, and output bit depth.
    """
    validated_model = validate_depth_model_name(model_name)
    if bit_depth not in ALLOWED_BIT_DEPTHS:
        raise ValueError(f"Unsupported bit_depth={bit_depth}. Must be 8 or 16.")
    path_obj = Path(image_path)
    if not path_obj.is_file():
        raise FileNotFoundError(f"Source keyframe image not found: {path_obj}")

    hasher = hashlib.sha256()
    hasher.update(
        f"model={validated_model}|bit_depth={int(bit_depth)}|".encode("utf-8")
    )
    with path_obj.open("rb") as fh:
        for chunk in iter(lambda: fh.read(65536), b""):
            hasher.update(chunk)
    return hasher.hexdigest()


def _get_pixels(im: Image.Image) -> Any:
    if hasattr(im, "get_flattened_data"):
        return im.get_flattened_data()
    return im.getdata()


def _extract_flat_float_grid(depth_source: Any) -> tuple[list[float], int, int]:
    """
    Converts a PIL.Image, torch.Tensor, numpy.ndarray, or nested 2D list
    into a flat list of floats plus `(width, height)`.
    """
    if isinstance(depth_source, Image.Image):
        gray = depth_source.convert("F")
        w, h = gray.size
        return [float(v) for v in _get_pixels(gray)], w, h

    if hasattr(depth_source, "detach"):
        depth_source = depth_source.detach().cpu()
    if hasattr(depth_source, "tolist"):
        rows = depth_source.tolist()
    else:
        rows = depth_source

    if not isinstance(rows, list) or not rows or not isinstance(rows[0], list):
        raise ValueError("Depth prediction must be a PIL.Image or non-empty 2D grid.")

    h = len(rows)
    w = len(rows[0])
    flat: list[float] = []
    for row in rows:
        if len(row) != w:
            raise ValueError("Depth grid rows must have uniform width.")
        flat.extend(float(v) for v in row)
    return flat, w, h


def normalize_depth_map_to_image(
    depth_source: Any,
    target_size: tuple[int, int],
    bit_depth: int = 8,
    smooth_radius: float = 1.2,
) -> Image.Image:
    """
    Normalizes raw depth predictions to [0, 1], resizes to `target_size`,
    applies subtle Gaussian smoothing for clean 3D mesh displacement, and
    returns an 8-bit ('L') or 16-bit ('I;16') grayscale PIL.Image.
    """
    if bit_depth not in ALLOWED_BIT_DEPTHS:
        raise ValueError(f"Unsupported bit_depth={bit_depth}. Must be 8 or 16.")
    target_w, target_h = int(target_size[0]), int(target_size[1])
    if target_w <= 0 or target_h <= 0:
        raise ValueError(f"Invalid target_size: {target_size}")

    flat, src_w, src_h = _extract_flat_float_grid(depth_source)
    min_v = min(flat)
    max_v = max(flat)
    span = max_v - min_v

    if span <= 1e-8:
        norm = [0.5] * len(flat)
    else:
        inv_span = 1.0 / span
        norm = [(v - min_v) * inv_span for v in flat]

    # Build normalized float image for smooth resize & gentle anti-staircase blur
    float_img = Image.new("F", (src_w, src_h))
    float_img.putdata(norm)
    if (src_w, src_h) != (target_w, target_h):
        float_img = float_img.resize((target_w, target_h), Image.Resampling.BICUBIC)

    if smooth_radius > 0.05:
        # Convert through high-precision grayscale for Pillow GaussianBlur compatibility
        temp_l = Image.new("L", (target_w, target_h))
        temp_l.putdata(
            [max(0, min(255, int(round(v * 255.0)))) for v in _get_pixels(float_img)]
        )
        blurred_l = temp_l.filter(ImageFilter.GaussianBlur(radius=smooth_radius))
        if bit_depth == 8:
            return blurred_l
        # Scale smoothed 0..255 cleanly to 16-bit 0..65535
        vals_16 = array("H", (int(v) * 257 for v in _get_pixels(blurred_l)))
        return Image.frombytes("I;16", (target_w, target_h), vals_16.tobytes())

    if bit_depth == 8:
        out_l = Image.new("L", (target_w, target_h))
        out_l.putdata(
            [max(0, min(255, int(round(v * 255.0)))) for v in _get_pixels(float_img)]
        )
        return out_l

    vals_16 = array(
        "H",
        (
            max(0, min(65535, int(round(v * 65535.0))))
            for v in _get_pixels(float_img)
        ),
    )
    return Image.frombytes("I;16", (target_w, target_h), vals_16.tobytes())


def create_depth_estimator(
    model_name: str = REQUIRED_DEPTH_MODEL,
) -> Callable[[Image.Image], Any]:
    """
    Lazily initializes a CPU-only Hugging Face `depth-estimation` pipeline for
    `depth-anything/Depth-Anything-V2-Small-hf`.
    """
    validated_model = validate_depth_model_name(model_name)
    from transformers import pipeline

    pipe = pipeline(
        task="depth-estimation",
        model=validated_model,
        device=-1,  # Strictly CPU for free GitHub Actions Ubuntu runners
    )

    def _estimate(img: Image.Image) -> Any:
        res = pipe(img)
        if isinstance(res, dict):
            if "predicted_depth" in res and res["predicted_depth"] is not None:
                return res["predicted_depth"]
            if "depth" in res and res["depth"] is not None:
                return res["depth"]
        raise RuntimeError(f"Unexpected depth-estimation output from '{validated_model}'.")

    return _estimate


def generate_depth_maps_for_project(
    project_path: str | Path,
    cache_dir: str | Path,
    out_dir: str | Path,
    model_name: str = REQUIRED_DEPTH_MODEL,
    bit_depth: int = 8,
    estimator_factory: Callable[[str], Callable[[Image.Image], Any]] | None = None,
) -> dict[str, str]:
    """
    Generates or reuses SHA-256 cached grayscale PNG depth maps strictly for
    `stage_3d` slides in `project.json`.
    Returns a mapping of `slide_id -> output filename`.
    """
    validated_model = validate_depth_model_name(model_name)
    if bit_depth not in ALLOWED_BIT_DEPTHS:
        raise ValueError(f"Unsupported bit_depth={bit_depth}. Must be 8 or 16.")

    proj_file = Path(project_path).resolve()
    proj_dir = proj_file.parent
    cache_root = Path(cache_dir).resolve()
    out_root = Path(out_dir).resolve()
    cache_root.mkdir(parents=True, exist_ok=True)
    out_root.mkdir(parents=True, exist_ok=True)

    with proj_file.open("r", encoding="utf-8") as fh:
        project = json.load(fh)

    slides = project.get("slides", [])
    targets: list[tuple[str, Path]] = []
    for slide in slides:
        if not is_stage_3d_slide(slide):
            continue
        split_cfg = slide.get("split_comparison")
        if isinstance(split_cfg, dict) and split_cfg.get("enabled", True):
            continue
        if str(slide.get("model_glb") or "").strip():
            continue
        if str(slide.get("video") or "").strip():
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
        targets.append((slide_id, img_path))

    manifest: dict[str, str] = {}
    estimator: Callable[[Image.Image], Any] | None = None
    factory = estimator_factory or create_depth_estimator

    for slide_id, img_path in targets:
        cache_key = compute_depth_cache_key(
            img_path, model_name=validated_model, bit_depth=bit_depth
        )
        cached_png = cache_root / f"{cache_key}.png"
        out_name = f"{slide_id}.png"
        out_png = out_root / out_name

        if cached_png.is_file():
            print(
                f"→ [DEPTH CACHE HIT] {slide_id} ({img_path.name}) -> {cache_key[:12]}.png"
            )
        else:
            if estimator is None:
                print(
                    f"→ Initializing CPU depth estimator: {validated_model} ({bit_depth}-bit PNG)"
                )
                estimator = factory(validated_model)
            print(f"→ [DEPTH INFER] {slide_id} ({img_path.name}) via {validated_model}")
            with Image.open(img_path) as src_im:
                oriented = ImageOps.exif_transpose(src_im).convert("RGB")
                target_size = oriented.size
                raw_depth = estimator(oriented)

            depth_im = normalize_depth_map_to_image(
                raw_depth,
                target_size=target_size,
                bit_depth=bit_depth,
            )
            depth_im.save(cached_png, format="PNG")
            print(
                f"  ✓ Cached depth map: {cached_png.name} ({depth_im.size[0]}x{depth_im.size[1]}, mode={depth_im.mode})"
            )

        shutil.copy2(cached_png, out_png)
        manifest[slide_id] = out_name

    manifest_path = out_root / "manifest.json"
    with manifest_path.open("w", encoding="utf-8") as fh:
        json.dump(manifest, fh, indent=2)

    print(f"✓ Depth maps ready ({len(manifest)} stage_3d slide(s)) -> {out_root}")
    return manifest


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Generate CPU-friendly Depth Anything V2 Small grayscale depth maps for stage_3d slides."
    )
    parser.add_argument("--project", required=True, help="Path to project.json")
    parser.add_argument(
        "--cache-dir",
        default=".cache/depth_maps",
        help="Persistent SHA-256 cache directory (default: .cache/depth_maps)",
    )
    parser.add_argument(
        "--out-dir",
        default="out/depth_maps",
        help="Temporary output directory for depth PNGs and manifest.json",
    )
    parser.add_argument(
        "--model",
        default=REQUIRED_DEPTH_MODEL,
        help=f"Depth model ID (strictly pinned to '{REQUIRED_DEPTH_MODEL}')",
    )
    parser.add_argument(
        "--bit-depth",
        type=int,
        choices=[8, 16],
        default=8,
        help="Output grayscale PNG bit depth (8 or 16, default: 8)",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(sys.argv[1:] if argv is None else argv)
    try:
        generate_depth_maps_for_project(
            project_path=args.project,
            cache_dir=args.cache_dir,
            out_dir=args.out_dir,
            model_name=args.model,
            bit_depth=args.bit_depth,
        )
    except Exception as exc:
        print(f"✖ Depth map generation failed: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
