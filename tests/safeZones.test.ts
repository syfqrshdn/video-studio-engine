import { describe, expect, it } from "vitest";
import { GRID_ZONE_LIST, GRID_ZONES } from "../src/presets/gridZones";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  TIKTOK_DEAD_ZONES,
  clampRectToSafeZone,
  intersectsDeadZone,
  isRectInSafeZone,
} from "../src/presets/safeZones";

describe("TikTok Shop safeZones & 9 Grid Preset Zones", () => {
  it("enforces exact dead-zone boundaries on 1080x1920", () => {
    expect(CANVAS_WIDTH).toBe(1080);
    expect(CANVAS_HEIGHT).toBe(1920);
    expect(TIKTOK_DEAD_ZONES.top.height).toBe(220);
    expect(TIKTOK_DEAD_ZONES.right.x).toBe(910);
    expect(TIKTOK_DEAD_ZONES.bottom.y).toBe(1460);

    // Overlap top dead zone
    expect(intersectsDeadZone({ x: 100, y: 180, width: 300, height: 80 })).toBe(true);
    // Overlap right-rail icons
    expect(intersectsDeadZone({ x: 820, y: 900, width: 140, height: 100 })).toBe(true);
    // Overlap bottom beg kuning dead zone
    expect(intersectsDeadZone({ x: 100, y: 1420, width: 300, height: 80 })).toBe(true);
    // Fully inside safe area
    expect(isRectInSafeZone({ x: 60, y: 300, width: 800, height: 120 })).toBe(true);
  });

  it("clamps overflowing overlay rectangles strictly into the safe zone", () => {
    const clampedTop = clampRectToSafeZone({ x: 10, y: 20, width: 400, height: 120 });
    expect(isRectInSafeZone(clampedTop)).toBe(true);
    expect(clampedTop.y).toBeGreaterThanOrEqual(220);

    const clampedRight = clampRectToSafeZone({ x: 850, y: 1000, width: 300, height: 120 });
    expect(isRectInSafeZone(clampedRight)).toBe(true);
    expect(clampedRight.x + clampedRight.width).toBeLessThanOrEqual(910);

    const clampedBottom = clampRectToSafeZone({ x: 100, y: 1650, width: 400, height: 150 });
    expect(isRectInSafeZone(clampedBottom)).toBe(true);
    expect(clampedBottom.y + clampedBottom.height).toBeLessThanOrEqual(1460);
  });

  it("guarantees all 9 Grid Preset Zone callout cards stay 100% inside safe bounds", () => {
    expect(GRID_ZONE_LIST).toHaveLength(9);
    for (const zone of GRID_ZONE_LIST) {
      const geom = GRID_ZONES[zone];
      expect(isRectInSafeZone(geom.cardBox)).toBe(true);
      expect(intersectsDeadZone(geom.cardBox)).toBe(false);
    }
  });
});
