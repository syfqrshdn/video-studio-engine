"""Python unit tests for commercial-safe BiRefNet cutouts & SHA-256 caching."""

from __future__ import annotations

import sys
from pathlib import Path

import pytest
from PIL import Image

# Ensure scripts/ is importable when pytest runs from repository root
REPO_ROOT = Path(__file__).resolve().parent.parent
sys.path.insert(0, str(REPO_ROOT / "scripts"))

from generate_cutouts import (  # noqa: E402
    REQUIRED_MODEL,
    apply_alpha_feather,
    compute_cutout_cache_key,
    validate_model_name,
)


def test_birefnet_general_is_allowed() -> None:
    assert validate_model_name("birefnet-general") == REQUIRED_MODEL
    assert validate_model_name("  BiRefNet-General ") == REQUIRED_MODEL


@pytest.mark.parametrize(
    "forbidden_model",
    [
        None,
        "",
        "   ",
        "bria-rmbg",
        "bria-rmbg-2.0",
        "birefnet-portrait",
        "u2net",
        "isnet-general-use",
    ],
)
def test_non_commercial_or_unspecified_models_are_blocked(
    forbidden_model: str | None,
) -> None:
    with pytest.raises(ValueError):
        validate_model_name(forbidden_model)


def test_cutout_cache_key_is_deterministic_and_sensitive_to_inputs(
    tmp_path: Path,
) -> None:
    img_a = tmp_path / "a.png"
    img_b = tmp_path / "b.png"
    Image.new("RGB", (64, 64), (10, 20, 30)).save(img_a)
    Image.new("RGB", (64, 64), (10, 20, 31)).save(img_b)

    key1 = compute_cutout_cache_key(img_a, feather=1.5)
    key2 = compute_cutout_cache_key(img_a, feather=1.5)
    key_diff_feather = compute_cutout_cache_key(img_a, feather=3.0)
    key_diff_image = compute_cutout_cache_key(img_b, feather=1.5)

    assert len(key1) == 64
    assert key1 == key2
    assert key1 != key_diff_feather
    assert key1 != key_diff_image


def test_apply_alpha_feather_preserves_dimensions_and_interior_opacity() -> None:
    im = Image.new("RGBA", (120, 120), (0, 0, 0, 0))
    for y in range(30, 90):
        for x in range(30, 90):
            im.putpixel((x, y), (200, 40, 40, 255))

    feathered = apply_alpha_feather(im, feather_radius=2.0)
    assert feathered.size == (120, 120)
    assert feathered.mode == "RGBA"
    # Center interior stays solid 255; outer transparent corners stay 0
    assert feathered.getpixel((60, 60))[3] == 255
    assert feathered.getpixel((0, 0))[3] == 0
    # Edge pixel transitions cleanly (< 255)
    assert feathered.getpixel((30, 60))[3] < 255
