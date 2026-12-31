import { describe, expect, it } from "vitest";
import {
  BUILTIN_THEMES,
  colorWithOpacity,
  resolveTheme,
} from "../src/themes/themes";

describe("themes & override merging", () => {
  it("provides all 4 built-in themes with valid tokens", () => {
    const ids = [
      "dark_blueprint",
      "clean_light",
      "stealth_matte",
      "high_energy",
    ] as const;

    for (const id of ids) {
      const t = resolveTheme(id);
      expect(t.id).toBe(id);
      expect(t.bg_color.length).toBeGreaterThan(3);
      expect(t.accent_color.length).toBeGreaterThan(3);
      expect(t.card_opacity).toBeGreaterThan(0);
      expect(t.card_opacity).toBeLessThanOrEqual(1);
    }
    expect(BUILTIN_THEMES.clean_light.is_light).toBe(true);
    expect(BUILTIN_THEMES.dark_blueprint.is_light).toBe(false);
    expect(BUILTIN_THEMES.dark_blueprint.surface_color).toBe("#121316");
    expect(BUILTIN_THEMES.dark_blueprint.grid_opacity).toBe(0);
    expect(BUILTIN_THEMES.dark_blueprint.surface_border).not.toContain("56, 189, 248");
  });

  it("deep-merges partial theme_overrides without mutating built-in themes", () => {
    const originalAccent = BUILTIN_THEMES.dark_blueprint.accent_color;
    const merged = resolveTheme("dark_blueprint", {
      accent_color: "#22C55E",
      card_opacity: 0.72,
      card_radius: 24,
      line_width: 3,
    });

    expect(merged.accent_color).toBe("#22C55E");
    expect(merged.card_opacity).toBe(0.72);
    expect(merged.card_radius).toBe(24);
    expect(merged.line_width).toBe(3);
    expect(merged.bg_color).toBe(BUILTIN_THEMES.dark_blueprint.bg_color);
    expect(BUILTIN_THEMES.dark_blueprint.accent_color).toBe(originalAccent);
  });

  it("converts hex colors cleanly via colorWithOpacity", () => {
    expect(colorWithOpacity("#38BDF8", 0.5)).toBe("rgba(56, 189, 248, 0.500)");
    expect(colorWithOpacity("#FFF", 0.25)).toBe("rgba(255, 255, 255, 0.250)");
    expect(colorWithOpacity("rgba(1, 2, 3, 0.8)", 0.5)).toBe("rgba(1, 2, 3, 0.8)");
  });
});
