import hashlib
import json
from pathlib import Path
import sys

import pytest
from PIL import Image, ImageDraw

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import prep_assets as pa  # noqa: E402


def _make_synthetic_mobile_screenshot(width: int = 360, height: int = 780) -> Image.Image:
    """
    Constructs a synthetic iOS/TikTok screenshot:
      - Top 24px black letterbox + 46px dark status bar (with white clock/battery specks)
      - Middle rich colorful product image (y: 70..640)
      - Bottom 140px dark TikTok "Find similar products" bar + white home indicator pill
    """
    img = Image.new("RGB", (width, height), (4, 4, 4))
    draw = ImageDraw.Draw(img)

    # Top iOS status bar specks (time on left, battery on right)
    draw.rectangle((18, 34, 62, 48), fill=(245, 245, 245))
    draw.rectangle((width - 54, 34, width - 18, 48), fill=(245, 245, 245))

    # Rich textured product photo band (y: 70..640)
    for y in range(70, 640):
        r = 90 + ((y * 3) % 120)
        g = 70 + ((y * 5) % 110)
        b = 110 + ((y * 7) % 100)
        draw.line([(0, y), (width - 1, y)], fill=(r, g, b))
    draw.ellipse((80, 200, 280, 480), fill=(220, 60, 50), outline=(245, 245, 245), width=6)

    # Bottom dark UI chrome + "Find similar products" pill + home indicator
    draw.rectangle((0, 640, width, height), fill=(12, 12, 14))
    draw.rounded_rectangle((70, 668, width - 70, 706), radius=16, fill=(42, 42, 46))
    draw.rounded_rectangle((115, height - 20, width - 115, height - 12), radius=4, fill=(235, 235, 235))

    return img


def test_auto_trim_screenshot_removes_letterbox_status_bar_and_bottom_chrome():
    shot = _make_synthetic_mobile_screenshot(360, 780)
    left, top, right, bottom = pa.detect_screenshot_trim_box(shot)

    assert left == 0
    assert right == 360
    # Trims top letterbox + iOS status bar (at least 60px)
    assert top >= 60
    assert top <= 85
    # Trims bottom "Find similar products" + home bar chrome (down to ~640px)
    assert bottom <= 655
    assert bottom >= 620

    trimmed = pa.auto_trim_screenshot_image(shot)
    assert trimmed.height < shot.height
    assert trimmed.height >= 540


def test_auto_trim_screenshot_does_not_overcrop_full_bleed_product_photo():
    img = Image.new("RGB", (360, 640), (140, 110, 95))
    draw = ImageDraw.Draw(img)
    for y in range(0, 640, 8):
        draw.line([(0, y), (359, y)], fill=(120, 90, 80), width=2)

    trimmed = pa.auto_trim_screenshot_image(img)
    assert trimmed.size == img.size


def test_apply_normalized_crop_extracts_exact_macro_region():
    img = Image.new("RGB", (200, 400), (20, 20, 20))
    draw = ImageDraw.Draw(img)
    draw.rectangle((50, 100, 149, 299), fill=(230, 57, 70))

    cropped = pa.apply_normalized_crop(img, [0.25, 0.25, 0.5, 0.5])
    assert cropped.size == (100, 200)
    assert cropped.getpixel((50, 100)) == (230, 57, 70)

    with pytest.raises(ValueError):
        pa.apply_normalized_crop(img, [0.7, 0.1, 0.5, 0.5])


def test_prep_assets_for_project_handles_videos_dir_trim_crop_and_imageless_split(tmp_path: Path):
    prod_dir = tmp_path / "products" / "cuff-demo"
    keyframes_dir = prod_dir / "keyframes"
    videos_dir = prod_dir / "videos"
    keyframes_dir.mkdir(parents=True)
    videos_dir.mkdir(parents=True)

    raw_photo = keyframes_dir / "01-untouched.png"
    raw_shot = keyframes_dir / "02-screenshot.png"
    raw_macro = keyframes_dir / "03-supplier.png"

    Image.new("RGB", (120, 160), (90, 110, 130)).save(raw_photo, format="PNG")
    _make_synthetic_mobile_screenshot(360, 780).save(raw_shot, format="PNG")
    Image.new("RGB", (200, 400), (50, 160, 80)).save(raw_macro, format="PNG")

    video_cfg = videos_dir / "01-cuff-mode.json"
    video_cfg.write_text(
        json.dumps(
            {
                "product_slug": "cuff-demo",
                "slides": [
                    {"id": "s1", "layout": "hero_hook", "image": "keyframes/01-untouched.png"},
                    {
                        "id": "s2",
                        "layout": "spec_pills",
                        "image": "keyframes/02-screenshot.png",
                        "auto_trim_screenshot": True,
                    },
                    {
                        "id": "s3",
                        "layout": "callout_pointers",
                        "image": "keyframes/03-supplier.png",
                        "crop": [0.2, 0.25, 0.5, 0.5],
                    },
                    {
                        "id": "s4",
                        "type": "stage_3d",
                        "image": "",
                        "split_comparison": {"enabled": True},
                    },
                ],
            }
        ),
        encoding="utf-8",
    )

    out_dir = tmp_path / "out" / "prepared"
    out_project = pa.prep_assets_for_project(video_cfg, out_dir)
    assert out_project.is_file()

    prepared = json.loads(out_project.read_text(encoding="utf-8"))
    slides = prepared["slides"]

    # Untouched slide keeps exact byte identity for SHA-256 cache hits
    untouched_out = out_dir / slides[0]["image"]
    assert hashlib.sha256(untouched_out.read_bytes()).hexdigest() == hashlib.sha256(
        raw_photo.read_bytes()
    ).hexdigest()

    # Screenshot slide was trimmed
    with Image.open(out_dir / slides[1]["image"]) as trimmed_im:
        assert trimmed_im.height < 780

    # Macro crop slide matches exact normalized dimensions
    with Image.open(out_dir / slides[2]["image"]) as macro_im:
        assert macro_im.size == (100, 200)

    # Imageless split_comparison slide stays empty
    assert slides[3]["image"] == ""


def test_prep_assets_processes_macro_items_trim_and_crop(tmp_path: Path):
    prod_dir = tmp_path / "products" / "macro-demo"
    keyframes_dir = prod_dir / "keyframes"
    videos_dir = prod_dir / "videos"
    keyframes_dir.mkdir(parents=True)
    videos_dir.mkdir(parents=True)

    raw_shot = keyframes_dir / "shot.png"
    raw_hardware = keyframes_dir / "hardware.png"
    _make_synthetic_mobile_screenshot(360, 780).save(raw_shot, format="PNG")
    hw_im = Image.new("RGB", (400, 400), (20, 20, 20))
    ImageDraw.Draw(hw_im).rectangle((100, 100, 299, 299), fill=(210, 45, 55))
    hw_im.save(raw_hardware, format="PNG")

    video_cfg = videos_dir / "02-macro.json"
    video_cfg.write_text(
        json.dumps(
            {
                "product_slug": "macro-demo",
                "slides": [
                    {
                        "id": "s-macro",
                        "layout": "macro_inspect",
                        "image": "",
                        "macro_items": [
                            {
                                "image": "keyframes/shot.png",
                                "auto_trim_screenshot": True,
                                "title": "STEEL D-RING",
                                "detail": "Clean trimmed shot",
                            },
                            {
                                "image": "keyframes/hardware.png",
                                "crop": [0.25, 0.25, 0.5, 0.5],
                                "title": "BOX STITCHING",
                                "detail": "Exact 200x200 center macro crop",
                            },
                        ],
                    }
                ],
            }
        ),
        encoding="utf-8",
    )

    out_dir = tmp_path / "out" / "prepared"
    out_project = pa.prep_assets_for_project(video_cfg, out_dir)
    prepared = json.loads(out_project.read_text(encoding="utf-8"))
    slide = prepared["slides"][0]

    assert slide["image"] == ""
    items = slide["macro_items"]
    assert len(items) == 2

    with Image.open(out_dir / items[0]["image"]) as trimmed_im:
        assert trimmed_im.height < 780

    with Image.open(out_dir / items[1]["image"]) as cropped_im:
        assert cropped_im.size == (200, 200)
        assert cropped_im.getpixel((100, 100)) == (210, 45, 55)

