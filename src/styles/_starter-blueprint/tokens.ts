import { loadFont as loadInter } from "@remotion/google-fonts/Inter";
import { loadFont as loadJetBrainsMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadSpaceGrotesk } from "@remotion/google-fonts/SpaceGrotesk";
import type { StyleTokens } from "../../engine/types";

const display = loadSpaceGrotesk("normal", {
  weights: ["600", "700"],
  subsets: ["latin"],
});

const body = loadInter("normal", {
  weights: ["400", "600"],
  subsets: ["latin"],
});

const mono = loadJetBrainsMono("normal", {
  weights: ["400", "700"],
  subsets: ["latin"],
});

export const BLUEPRINT_TOKENS: StyleTokens = {
  canvasBackground: "#07101F",
  surface: "rgba(14, 28, 54, 0.88)",
  surfaceAlt: "rgba(19, 39, 74, 0.92)",
  border: "rgba(56, 189, 248, 0.42)",
  textPrimary: "#F8FAFC",
  textSecondary: "#94A3B8",
  accent: "#38BDF8",
  accentContrast: "#04101E",
  displayFont: display.fontFamily,
  bodyFont: body.fontFamily,
  monoFont: mono.fontFamily,
  radius: 14,
};
