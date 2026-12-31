import { describe, expect, it } from "vitest";
import {
  OUTRO_TEXT_FADE_LEAD_SEC,
  computeOutroTextExitOpacity,
  shouldRenderOutroCta,
} from "../src/remotion/layouts/OutroSlide";

describe("outro layout CTA guard & 0.3s loop exit fade", () => {
  it("omits CTA pill container whenever cta_label is empty, whitespace, or omitted", () => {
    expect(shouldRenderOutroCta(undefined)).toBe(false);
    expect(shouldRenderOutroCta("")).toBe(false);
    expect(shouldRenderOutroCta("   ")).toBe(false);
    expect(shouldRenderOutroCta("Tap Yellow Basket")).toBe(true);
    expect(shouldRenderOutroCta("  Check sizing  ")).toBe(true);
  });

  it("fades out Slide 5 text starting 0.3s before the end and reaches 0 cleanly at 60fps", () => {
    expect(OUTRO_TEXT_FADE_LEAD_SEC).toBe(0.3);
    const fps = 60;
    const durationFrames = 180; // 3.0s

    // Full opacity before the 0.3s exit window (frame <= 162)
    expect(computeOutroTextExitOpacity(0, durationFrames, fps)).toBe(1);
    expect(computeOutroTextExitOpacity(120, durationFrames, fps)).toBe(1);
    expect(computeOutroTextExitOpacity(162, durationFrames, fps)).toBe(1);

    // Mid-fade strictly between 0 and 1
    const mid = computeOutroTextExitOpacity(167, durationFrames, fps);
    expect(mid).toBeGreaterThan(0);
    expect(mid).toBeLessThan(1);

    // Reaches 0 before Slide 1 text rises in the seamless loop bridge
    expect(computeOutroTextExitOpacity(172, durationFrames, fps)).toBe(0);
    expect(computeOutroTextExitOpacity(179, durationFrames, fps)).toBe(0);
  });

  it("fades out Slide 5 text cleanly at 30fps and handles short durations safely", () => {
    const fps = 30;
    const durationFrames = 90; // 3.0s
    expect(computeOutroTextExitOpacity(81, durationFrames, fps)).toBe(1);
    expect(computeOutroTextExitOpacity(86, durationFrames, fps)).toBe(0);
    expect(computeOutroTextExitOpacity(89, durationFrames, fps)).toBe(0);

    // Short 0.5s slide (30 frames @ 60fps) stays monotonically valid
    expect(computeOutroTextExitOpacity(0, 30, 60)).toBe(1);
    expect(computeOutroTextExitOpacity(29, 30, 60)).toBe(0);
  });
});
