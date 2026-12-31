import { Config } from "@remotion/cli/config";

type OpenGlRenderer = Parameters<typeof Config.setChromiumOpenGlRenderer>[0];

const VALID_GL_RENDERERS: readonly OpenGlRenderer[] = [
  "angle",
  "angle-egl",
  "egl",
  "swangle",
  "swiftshader",
  "vulkan",
];

function resolveConfiguredGl(): OpenGlRenderer {
  const envVal = (process.env.REMOTION_GL ?? "angle").trim() as OpenGlRenderer;
  return VALID_GL_RENDERERS.includes(envVal) ? envVal : "angle";
}

// Default to ANGLE (--gl=angle) for WebGL consistency, with SwiftShader (`swangle`)
// automatic fallback handled in `scripts/render_variant.ts` on headless CPU runners.
Config.setChromiumOpenGlRenderer(resolveConfiguredGl());
