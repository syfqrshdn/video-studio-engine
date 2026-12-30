import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadJetBrainsMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadMontserrat } from "@remotion/google-fonts/Montserrat";
import type { StyleTokens } from "../../engine/types";

const display = loadMontserrat("normal", {
  weights: ["700", "800"],
  subsets: ["latin"],
});

const body = loadInter("normal", {
  weights: ["500", "700"],
  subsets: ["latin"],
});

const mono = loadJetBrainsMono("normal", {
  weights: ["700"],
  subsets: ["latin"],
});

export const NATIVE_UGC_TOKENS: StyleTokens = {
  canvasBackground: "#0B0C10",
  surface: "rgba(24, 25, 32, 0.86)",
  surfaceAlt: "rgba(255, 255, 255, 0.96)",
  border: "rgba(255, 255, 255, 0.16)",
  textPrimary: "#FFFFFF",
  textSecondary: "#D4D4D8",
  accent: "#FE2C55",
  accentContrast: "#FFFFFF",
  displayFont: display.fontFamily,
  bodyFont: body.fontFamily,
  monoFont: mono.fontFamily,
  radius: 22,
};

export const UGC_CYAN = "#25F4EE";
export const UGC_YELLOW = "#FFE600";
