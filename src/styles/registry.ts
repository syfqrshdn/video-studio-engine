import type { MediaSlotTheme, StyleKit } from "../engine/types";
import { starterBlueprintKit } from "./_starter-blueprint";
import { starterMinimalKit } from "./_starter-minimal";
import { starterNativeUgcKit } from "./_starter-native-ugc";

/**
 * Central registry of all pluggable Style Kits.
 * Register newly created kits here without ever modifying src/engine/.
 */
export const STYLE_KIT_REGISTRY = {
  "_starter-blueprint": starterBlueprintKit,
  "_starter-minimal": starterMinimalKit,
  "_starter-native-ugc": starterNativeUgcKit,
} as const satisfies Record<string, StyleKit>;

export type StyleKitId = keyof typeof STYLE_KIT_REGISTRY;

export const getStyleKit = (id: StyleKitId): StyleKit => {
  return STYLE_KIT_REGISTRY[id];
};

export const listStyleKits = (): readonly StyleKit[] => {
  return Object.values(STYLE_KIT_REGISTRY);
};

/**
 * Adapts a StyleKit's tokens into the neutral MediaSlotTheme contract
 * consumed by src/engine/MediaStage.tsx.
 */
export const toMediaSlotTheme = (kit: StyleKit): MediaSlotTheme => {
  return {
    surface: kit.tokens.surface,
    border: kit.tokens.border,
    textPrimary: kit.tokens.textPrimary,
    textSecondary: kit.tokens.textSecondary,
    accent: kit.tokens.accent,
    fontFamily: kit.tokens.bodyFont,
    monoFontFamily: kit.tokens.monoFont,
    borderRadius: kit.tokens.radius,
  };
};
