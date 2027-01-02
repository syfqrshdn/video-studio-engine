#!/usr/bin/env python3
"""
Automatic Asset Pre-Processor & Screenshot Cleaner (`scripts/prep_assets.py`).

Runs automatically before Remotion / BiRefNet / Depth Anything V2 in CI, writing
cleaned & cropped temporary assets + a rewritten temporary `project.json` into
`--out-dir` (e.g. `out/prepared`, gitignored — never committed to git).

Capabilities:
  - `auto_trim_screenshot: true`: Auto-detects and trims iOS/TikTok screenshot
    black/white letterbox bars, top status bar bands, and bottom UI chrome
    (e.g. "Find similar products" / home indicator bars).
  - `crop: [x, y, w, h]` (normalized 0..1): Generates clean macro detail
    close-ups from supplier/review photos automatically.
  - Preserves exact source bytes for slides that need no prep so SHA-256
    cutout and depth-map caches hit identically on repeat runs.

Usage:
  python3 scripts/prep_assets.py \
    --project products/<slug>/videos/01-cuff-mode.json \
    --out-dir out/prepared
"""

from __future__ import annotations

import argparse
import copy
import json
import shutil
import sys
from pathlib import Path
from typing import Any, Sequence

from PIL import Image, ImageOps


def resolve_slide_image_path(project_file: Path, image_rel: str) -> Path:
    """
    Resolves a slide's relative `image` path against the config directory,
    falling back to the parent product folder when configs live in `videos/`.
    """
    direct = (project_file.parent / image_rel).resolve()
    if direct.is_file():
        return direct
    if project_file.parent.name == "videos":
        parent_candidate = (project_file.parent.parent / image_rel).resolve()
        if parent_candidate.is_file():
            return parent_candidate
    raise FileNotFoundError(
        f"Slide image '{image_rel}' not found relative to {project_file.parent}"
    )


def _analyze_line(values: bytes) -> tuple[float, float, float, float, float]:
    """
    Returns `(mean_luma, mad_from_mean, black_ratio, dark_chrome_ratio, light_ratio)`
    for a row/column of 8-bit grayscale luminance bytes.
    """
    n = len(values)
    if n == 0:
        return (0.0, 0.0, 1.0, 1.0, 0.0)
    total = sum(values)
    mean = total / n
    mad = sum(abs(v - mean) for v in values) / n
    black = sum(1 for v in values if v <= 24) / n
    dark_chrome = sum(1 for v in values if v <= 56) / n
    light = sum(1 for v in values if v >= 232) / n
    return (mean, mad, black, dark_chrome, light)


def _is_letterbox_line(
    mean: float, mad: float, black: float, _dark_chrome: float, light: float
) -> bool:
    """Detects uniform black/near-black or solid white letterbox bars."""
    if black >= 0.94 and mean <= 20.0 and mad <= 10.0:
        return True
    if light >= 0.96 and mean >= 242.0 and mad <= 8.0:
        return True
    return False


def _is_mobile_chrome_row(
    mean: float, mad: float, black: float, dark_chrome: float, light: float
) -> bool:
    """
    Detects iOS/TikTok status bar or bottom UI chrome rows (e.g. 'Find similar
    products' pill bar, dark/light system dock, or home indicator bar) where
    most of the row is a uniform chrome background with high-contrast icons/text.
    """
    if _is_letterbox_line(mean, mad, black, dark_chrome, light):
        return True
    # Dark chrome bar (black/charcoal bar with white status icons, home indicator, or gray pill button)
    if dark_chrome >= 0.58 and mean <= 115.0:
        return True
    # Light chrome bar (white system bar with dark icons/home indicator/text)
    if light >= 0.58 and mean >= 145.0:
        return True
    return False


def detect_screenshot_trim_box(image: Image.Image) -> tuple[int, int, int, int]:
    """
    Detects `(left, top, right, bottom)` crop coordinates removing iOS/TikTok
    screenshot letterbox bars, top status bar, and bottom UI chrome.
    """
    gray = image.convert("L")
    w, h = gray.size
    if w < 32 or h < 32:
        return (0, 0, w, h)

    raw = gray.tobytes()

    def row_bytes(y: int) -> bytes:
        start = y * w
        return raw[start : start + w]

    def col_bytes(x: int) -> bytes:
        return raw[x::w]

    max_top_trim = int(h * 0.28)
    max_bottom_trim = int(h * 0.28)
    max_side_trim = int(w * 0.22)

    top = 0
    bottom = h
    left = 0
    right = w

    # Pass 1: Trim outer black/white letterbox bars on all 4 edges
    while top < max_top_trim and _is_letterbox_line(*_analyze_line(row_bytes(top))):
        top += 1

    while bottom - 1 > h - max_bottom_trim and _is_letterbox_line(
        *_analyze_line(row_bytes(bottom - 1))
    ):
        bottom -= 1

    while left < max_side_trim and _is_letterbox_line(*_analyze_line(col_bytes(left))):
        left += 1

    while right - 1 > w - max_side_trim and _is_letterbox_line(
        *_analyze_line(col_bytes(right - 1))
    ):
        right -= 1

    # Pass 2: On tall mobile screenshots (aspect >= 1.45), trim iOS status bar & bottom UI chrome
    eff_w = max(1, right - left)
    eff_h = max(1, bottom - top)
    if (eff_h / eff_w) >= 1.45:
        status_limit = min(bottom - 32, top + int(eff_h * 0.12))
        scan_top = top
        while scan_top < status_limit:
            rb = row_bytes(scan_top)[left:right]
            if _is_mobile_chrome_row(*_analyze_line(rb)):
                scan_top += 1
            else:
                break
        if scan_top - top >= int(eff_h * 0.025):
            top = scan_top

        chrome_limit = max(top + 32, bottom - int(eff_h * 0.22))
        scan_bottom = bottom
        while scan_bottom - 1 >= chrome_limit:
            rb = row_bytes(scan_bottom - 1)[left:right]
            if _is_mobile_chrome_row(*_analyze_line(rb)):
                scan_bottom -= 1
            else:
                break
        if bottom - scan_bottom >= int(eff_h * 0.03):
            bottom = scan_bottom

    # Safety clamp: never trim away > 45% height or > 30% width
    if (bottom - top) < int(h * 0.55) or (right - left) < int(w * 0.70):
        return (0, 0, w, h)

    return (left, top, right, bottom)


def auto_trim_screenshot_image(image: Image.Image) -> Image.Image:
    """Trims detected iOS/TikTok screenshot letterbox and UI chrome bars."""
    box = detect_screenshot_trim_box(image)
    if box == (0, 0, image.width, image.height):
        return image
    return image.crop(box)


def apply_normalized_crop(
    image: Image.Image, crop: Sequence[float]
) -> Image.Image:
    """
    Crops `image` using normalized `[x, y, w, h]` coordinates in `[0, 1]`.
    """
    if len(crop) != 4:
        raise ValueError(f"crop must have exactly 4 values [x, y, w, h], got {crop!r}")
    nx, ny, nw, nh = (float(crop[0]), float(crop[1]), float(crop[2]), float(crop[3]))
    if not (0.0 <= nx < 1.0 and 0.0 <= ny < 1.0 and 0.0 < nw <= 1.0 and 0.0 < nh <= 1.0):
        raise ValueError(f"crop values out of normalized [0, 1] bounds: {crop!r}")
    if nx + nw > 1.0001 or ny + nh > 1.0001:
        raise ValueError(f"crop exceeds image bounds (x+w or y+h > 1): {crop!r}")

    w, h = image.size
    left = max(0, min(w - 1, int(round(nx * w))))
    top = max(0, min(h - 1, int(round(ny * h))))
    right = max(left + 1, min(w, int(round((nx + nw) * w))))
    bottom = max(top + 1, min(h, int(round((ny + nh) * h))))
    return image.crop((left, top, right, bottom))


def _save_prepared_image(img: Image.Image, dest: Path) -> None:
    ext = dest.suffix.lower()
    if ext in (".jpg", ".jpeg"):
        rgb = img.convert("RGB")
        rgb.save(dest, format="JPEG", quality=94, optimize=True)
    elif ext == ".webp":
        img.save(dest, format="WEBP", quality=92)
    else:
        img.save(dest, format="PNG")


def prep_assets_for_project(
    project_path: str | Path,
    out_dir: str | Path,
) -> Path:
    """
    Prepares slide images (screenshot trimming + normalized macro cropping) into
    a temporary build directory and emits a rewritten `project.json` referencing
    the prepared local assets.
    """
    proj_file = Path(project_path).resolve()
    out_root = Path(out_dir).resolve()
    assets_dir = out_root / "assets"
    assets_dir.mkdir(parents=True, exist_ok=True)

    with proj_file.open("r", encoding="utf-8") as fh:
        project = json.load(fh)

    prepared_project = copy.deepcopy(project)
    slides = prepared_project.get("slides", [])
    processed_count = 0

    def _prepare_single_image(
        src_rel: str,
        dest_name: str,
        needs_trim: bool,
        crop_spec: Any,
        label: str,
    ) -> str:
        nonlocal processed_count
        src_path = resolve_slide_image_path(proj_file, src_rel)
        dest_path = assets_dir / dest_name

        if needs_trim or crop_spec is not None:
            with Image.open(src_path) as raw_im:
                working = ImageOps.exif_transpose(raw_im)
                orig_size = working.size
                if needs_trim:
                    working = auto_trim_screenshot_image(working)
                if crop_spec is not None:
                    working = apply_normalized_crop(working, crop_spec)
                _save_prepared_image(working, dest_path)
                processed_count += 1
                print(
                    f"→ [PREP] {label} ({src_path.name}): "
                    f"{orig_size[0]}x{orig_size[1]} -> {working.size[0]}x{working.size[1]} "
                    f"(trim={needs_trim}, crop={crop_spec is not None})"
                )
        else:
            # Byte-exact copy preserves SHA-256 cutout/depth cache determinism
            shutil.copy2(src_path, dest_path)

        return f"assets/{dest_name}"

    for idx, slide in enumerate(slides):
        slide_label = str(slide.get("id", idx))
        image_rel = str(slide.get("image") or "").strip()
        if image_rel:
            src_name = resolve_slide_image_path(proj_file, image_rel).name
            slide["image"] = _prepare_single_image(
                src_rel=image_rel,
                dest_name=f"{idx:02d}-{src_name}",
                needs_trim=bool(slide.get("auto_trim_screenshot", False)),
                crop_spec=slide.get("crop"),
                label=slide_label,
            )

        model_rel = str(slide.get("model_glb") or "").strip()
        if model_rel:
            model_src = resolve_slide_image_path(proj_file, model_rel)
            model_dest_name = f"{idx:02d}-model-{model_src.name}"
            shutil.copy2(model_src, assets_dir / model_dest_name)
            slide["model_glb"] = f"assets/{model_dest_name}"

        video_rel = str(slide.get("video") or "").strip()
        if video_rel:
            video_src = resolve_slide_image_path(proj_file, video_rel)
            video_dest_name = f"{idx:02d}-video-{video_src.name}"
            shutil.copy2(video_src, assets_dir / video_dest_name)
            slide["video"] = f"assets/{video_dest_name}"

        macro_items = slide.get("macro_items")
        if isinstance(macro_items, list):
            for m_idx, item in enumerate(macro_items):
                if not isinstance(item, dict):
                    continue
                item_img = str(item.get("image") or "").strip()
                if not item_img:
                    continue
                m_src_name = resolve_slide_image_path(proj_file, item_img).name
                item["image"] = _prepare_single_image(
                    src_rel=item_img,
                    dest_name=f"{idx:02d}-macro-{m_idx:02d}-{m_src_name}",
                    needs_trim=bool(item.get("auto_trim_screenshot", False)),
                    crop_spec=item.get("crop"),
                    label=f"{slide_label}[macro:{m_idx}]",
                )

    out_project_path = out_root / "project.json"
    with out_project_path.open("w", encoding="utf-8") as fh:
        json.dump(prepared_project, fh, indent=2)

    print(
        f"✓ Asset prep complete ({processed_count} transformed, {len(slides)} total slide(s)) -> {out_project_path}"
    )
    return out_project_path


def parse_args(argv: list[str]) -> argparse.Namespace:
    parser = argparse.ArgumentParser(
        description="Auto-trim iOS/TikTok screenshots and apply normalized macro crops before render."
    )
    parser.add_argument("--project", required=True, help="Path to video config JSON")
    parser.add_argument(
        "--out-dir",
        default="out/prepared",
        help="Temporary output directory for prepared assets and project.json (default: out/prepared)",
    )
    return parser.parse_args(argv)


def main(argv: list[str] | None = None) -> int:
    args = parse_args(sys.argv[1:] if argv is None else argv)
    try:
        prep_assets_for_project(
            project_path=args.project,
            out_dir=args.out_dir,
        )
    except Exception as exc:
        print(f"✖ Asset prep failed: {exc}", file=sys.stderr)
        return 1
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
