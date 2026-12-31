import json
from pathlib import Path
import sys

import pytest
from PIL import Image

ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(ROOT / "scripts"))

import generate_depth_maps as gdm  # noqa: E402


def test_depth_model_is_pinned_to_depth_anything_v2_small():
    assert (
        gdm.validate_depth_model_name("depth-anything/Depth-Anything-V2-Small-hf")
        == "depth-anything/Depth-Anything-V2-Small-hf"
    )


@pytest.mark.parametrize(
    "bad_model",
    [None, "", "   ", "depth-anything/Depth-Anything-V2-Large-hf", "intel/dpt-large"],
)
def test_unapproved_depth_models_are_rejected(bad_model):
    with pytest.raises(ValueError):
        gdm.validate_depth_model_name(bad_model)


def test_is_stage_3d_slide_matches_only_stage_3d():
    assert gdm.is_stage_3d_slide({"type": "stage_3d"}) is True
    assert gdm.is_stage_3d_slide({"layout": "stage_3d"}) is True
    for layout in ("hero_hook", "callout_pointers", "comparison_split", "spec_pills", "outro"):
        assert gdm.is_stage_3d_slide({"layout": layout}) is False


def test_normalize_depth_map_outputs_8bit_and_16bit_grayscale_png(tmp_path: Path):
    grid = [
        [0.0, 0.25, 0.5, 1.0],
        [0.1, 0.4, 0.7, 0.9],
        [0.2, 0.5, 0.8, 0.95],
    ]
    im8 = gdm.normalize_depth_map_to_image(grid, target_size=(32, 48), bit_depth=8)
    assert im8.size == (32, 48)
    assert im8.mode == "L"
    out8 = tmp_path / "depth8.png"
    im8.save(out8, format="PNG")
    assert out8.is_file()

    im16 = gdm.normalize_depth_map_to_image(grid, target_size=(32, 48), bit_depth=16)
    assert im16.size == (32, 48)
    assert im16.mode == "I;16"
    out16 = tmp_path / "depth16.png"
    im16.save(out16, format="PNG")
    assert out16.is_file()

    # Constant depth map should not divide by zero
    flat = gdm.normalize_depth_map_to_image([[5.0, 5.0], [5.0, 5.0]], target_size=(16, 16))
    assert flat.size == (16, 16)
    assert flat.mode == "L"


def test_generate_depth_maps_only_runs_for_stage_3d_and_uses_sha256_cache(tmp_path: Path):
    keyframes_dir = tmp_path / "keyframes"
    keyframes_dir.mkdir()
    img_2d = keyframes_dir / "01-hero.png"
    img_3d = keyframes_dir / "02-stage3d.png"
    Image.new("RGB", (64, 96), (20, 30, 40)).save(img_2d, format="PNG")
    Image.new("RGB", (64, 96), (120, 80, 60)).save(img_3d, format="PNG")

    # 1. Pure 2D project -> estimator must NEVER be initialized
    project_2d = tmp_path / "project_2d.json"
    project_2d.write_text(
        json.dumps(
            {
                "slides": [
                    {"id": "s1", "layout": "hero_hook", "image": "keyframes/01-hero.png"},
                ]
            }
        ),
        encoding="utf-8",
    )
    calls = {"factory": 0, "infer": 0}

    def fake_factory(_model: str):
        calls["factory"] += 1

        def _estimate(_img: Image.Image):
            calls["infer"] += 1
            return [[0.0, 1.0], [0.5, 0.8]]

        return _estimate

    out_2d = tmp_path / "out_2d"
    manifest_2d = gdm.generate_depth_maps_for_project(
        project_path=project_2d,
        cache_dir=tmp_path / "cache",
        out_dir=out_2d,
        estimator_factory=fake_factory,
    )
    assert manifest_2d == {}
    assert calls["factory"] == 0
    assert calls["infer"] == 0

    # 2. Mixed 2D + stage_3d project -> runs ONLY for stage_3d slide
    project_mixed = tmp_path / "project_mixed.json"
    project_mixed.write_text(
        json.dumps(
            {
                "slides": [
                    {"id": "s1", "layout": "hero_hook", "image": "keyframes/01-hero.png"},
                    {"id": "s2", "type": "stage_3d", "image": "keyframes/02-stage3d.png"},
                ]
            }
        ),
        encoding="utf-8",
    )

    out_mixed = tmp_path / "out_mixed"
    manifest_1 = gdm.generate_depth_maps_for_project(
        project_path=project_mixed,
        cache_dir=tmp_path / "cache",
        out_dir=out_mixed,
        estimator_factory=fake_factory,
    )
    assert manifest_1 == {"s2": "s2.png"}
    assert (out_mixed / "s2.png").is_file()
    assert not (out_mixed / "s1.png").exists()
    assert calls["factory"] == 1
    assert calls["infer"] == 1

    # 3. Repeat run hits SHA-256 cache without re-running inference
    out_mixed_2 = tmp_path / "out_mixed_2"
    manifest_2 = gdm.generate_depth_maps_for_project(
        project_path=project_mixed,
        cache_dir=tmp_path / "cache",
        out_dir=out_mixed_2,
        estimator_factory=fake_factory,
    )
    assert manifest_2 == {"s2": "s2.png"}
    assert (out_mixed_2 / "s2.png").is_file()
    assert calls["infer"] == 1
