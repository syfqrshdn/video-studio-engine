import { loadFont as loadPlusJakartaSans } from "@remotion/google-fonts/PlusJakartaSans";
import { loadFont as loadSpaceMono } from "@remotion/google-fonts/SpaceMono";
import type { StyleTokens } from "../../engine/types";

const grotesk = loadPlusJakartaSans("normal", {
  weights: ["500", "700", "800"],
  subsets: ["latin"],
});

const mono = loadSpaceMono("normal", {
  weights: ["400", "700"],
  subsets: ["latin"],
});

export const MINIMAL_TOKENS: StyleTokens = {
  canvasBackground: "#F7F4EE",
  surface: "#FFFFFF",
  surfaceAlt: "#EFE9DD",
  border: "#1A1918",
  textPrimary: "#141413",
  textSecondary: "#57534E",
  accent: "#FF5A36",
  accentContrast: "#FFFFFF",
  displayFont: grotesk.fontFamily,
  bodyFont: grotesk.fontFamily,
  monoFont: mono.fontFamily,
  radius: 18,
};

export const MINIMAL_HIGHLIGHTER = "#FFE14D";
