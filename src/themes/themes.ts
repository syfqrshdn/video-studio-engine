import type { ThemeId, ThemeOverrides } from "../schema/projectSchema";

export type ResolvedTheme = {
  readonly id: ThemeId;
  readonly display_name: string;
  readonly is_light: boolean;
  readonly bg_color: string;
  readonly surface_color: string;
  readonly surface_border: string;
  readonly accent_color: string;
  readonly accent_secondary: string;
  readonly text_primary: string;
  readonly text_secondary: string;
  readonly text_on_accent: string;
  readonly font_display: string;
  readonly font_body: string;
  readonly font_mono: string;
  readonly card_opacity: number;
  readonly card_radius: number;
  readonly line_width: number;
  readonly grid_color: string;
  readonly grid_opacity: number;
  readonly vignette_color: string;
  readonly light_sweep_color: string;
};

const DISPLAY_SANS =
  '"SF Pro Display", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
const BODY_SANS =
  '"SF Pro Text", "Inter", -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif';
const TECH_MONO =
  '"SF Mono", "JetBrains Mono", ui-monospace, SFMono-Regular, Menlo, Consolas, monospace';

export const BUILTIN_THEMES: Record<ThemeId, ResolvedTheme> = {
  dark_blueprint: {
    id: "dark_blueprint",
    display_name: "Dark Blueprint",
    is_light: false,
    bg_color: "#07101E",
    surface_color: "#0B1628",
    surface_border: "rgba(56, 189, 248, 0.42)",
    accent_color: "#38BDF8",
    accent_secondary: "#22D3EE",
    text_primary: "#F8FAFC",
    text_secondary: "#CBD5E1",
    text_on_accent: "#06101F",
    font_display: DISPLAY_SANS,
    font_body: BODY_SANS,
    font_mono: TECH_MONO,
    card_opacity: 0.84,
    card_radius: 18,
    line_width: 2.2,
    grid_color: "#38BDF8",
    grid_opacity: 0.14,
    vignette_color: "rgba(4, 9, 18, 0.72)",
    light_sweep_color: "rgba(56, 189, 248, 0.24)",
  },
  clean_light: {
    id: "clean_light",
    display_name: "Clean Light",
    is_light: true,
    bg_color: "#F6F7F9",
    surface_color: "#FFFFFF",
    surface_border: "rgba(15, 23, 42, 0.16)",
    accent_color: "#0F172A",
    accent_secondary: "#2563EB",
    text_primary: "#0F172A",
    text_secondary: "#475569",
    text_on_accent: "#FFFFFF",
    font_display: DISPLAY_SANS,
    font_body: BODY_SANS,
    font_mono: TECH_MONO,
    card_opacity: 0.9,
    card_radius: 20,
    line_width: 2,
    grid_color: "#0F172A",
    grid_opacity: 0.06,
    vignette_color: "rgba(15, 23, 42, 0.12)",
    light_sweep_color: "rgba(255, 255, 255, 0.55)",
  },
  stealth_matte: {
    id: "stealth_matte",
    display_name: "Stealth Matte",
    is_light: false,
    bg_color: "#09090B",
    surface_color: "#141417",
    surface_border: "rgba(244, 244, 245, 0.22)",
    accent_color: "#E4E4E7",
    accent_secondary: "#A1A1AA",
    text_primary: "#FAFAFA",
    text_secondary: "#A1A1AA",
    text_on_accent: "#09090B",
    font_display: DISPLAY_SANS,
    font_body: BODY_SANS,
    font_mono: TECH_MONO,
    card_opacity: 0.88,
    card_radius: 14,
    line_width: 1.8,
    grid_color: "#FFFFFF",
    grid_opacity: 0.06,
    vignette_color: "rgba(0, 0, 0, 0.78)",
    light_sweep_color: "rgba(255, 255, 255, 0.18)",
  },
  high_energy: {
    id: "high_energy",
    display_name: "High Energy",
    is_light: false,
    bg_color: "#0F0712",
    surface_color: "#1A0D1F",
    surface_border: "rgba(251, 146, 60, 0.5)",
    accent_color: "#F97316",
    accent_secondary: "#FACC15",
    text_primary: "#FFFFFF",
    text_secondary: "#FDE68A",
    text_on_accent: "#0F0712",
    font_display: DISPLAY_SANS,
    font_body: BODY_SANS,
    font_mono: TECH_MONO,
    card_opacity: 0.86,
    card_radius: 16,
    line_width: 2.6,
    grid_color: "#F97316",
    grid_opacity: 0.12,
    vignette_color: "rgba(12, 4, 16, 0.74)",
    light_sweep_color: "rgba(250, 204, 21, 0.24)",
  },
};

/**
 * Converts a #RGB or #RRGGBB hex string into an rgba() CSS string with opacity.
 * Falls back cleanly to the input color if it is already rgb()/rgba()/hsl().
 */
export function colorWithOpacity(color: string, opacity: number): string {
  const clamped = Math.max(0, Math.min(1, opacity));
  const hex = color.trim();
  if (/^#[0-9a-fA-F]{6}$/.test(hex)) {
    const r = Number.parseInt(hex.slice(1, 3), 16);
    const g = Number.parseInt(hex.slice(3, 5), 16);
    const b = Number.parseInt(hex.slice(5, 7), 16);
    return `rgba(${r}, ${g}, ${b}, ${clamped.toFixed(3)})`;
  }
  if (/^#[0-9a-fA-F]{3}$/.test(hex)) {
    const r = Number.parseInt(hex[1] + hex[1], 16);
    const g = Number.parseInt(hex[2] + hex[2], 16);
    const b = Number.parseInt(hex[3] + hex[3], 16);
    return `rgba(${r}, ${g}, ${b}, ${clamped.toFixed(3)})`;
  }
  return color;
}

/**
 * Resolves a built-in theme merged cleanly with optional `theme_overrides`.
 */
export function resolveTheme(
  themeId: ThemeId,
  overrides?: ThemeOverrides,
): ResolvedTheme {
  const base = BUILTIN_THEMES[themeId];
  if (!overrides) {
    return base;
  }

  return {
    ...base,
    bg_color: overrides.bg_color ?? base.bg_color,
    surface_color: overrides.surface_color ?? base.surface_color,
    accent_color: overrides.accent_color ?? base.accent_color,
    text_primary: overrides.text_primary ?? base.text_primary,
    text_secondary: overrides.text_secondary ?? base.text_secondary,
    font_display: overrides.font_display ?? base.font_display,
    font_body: overrides.font_body ?? base.font_body,
    card_opacity: overrides.card_opacity ?? base.card_opacity,
    card_radius: overrides.card_radius ?? base.card_radius,
    line_width: overrides.line_width ?? base.line_width,
  };
}
