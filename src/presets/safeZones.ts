/**
 * Strict 1080x1920 TikTok Shop Safe-Zone Geometry.
 *
 * Enforces AGENTS.md Invariant #3:
 *   - Top dead zone    : y: 0..220       (status bar, Following / For You / Shop tabs)
 *   - Right dead zone  : x: 910..1080, y: 680..1580 (profile, like, comment, bookmark, share)
 *   - Bottom dead zone : y: 1460..1920   (beg kuning yellow basket card, caption, audio ticker)
 */

export const CANVAS_WIDTH = 1080 as const;
export const CANVAS_HEIGHT = 1920 as const;

export type SafeRect = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

export const TIKTOK_DEAD_ZONES = {
  top: { x: 0, y: 0, width: CANVAS_WIDTH, height: 220 },
  right: { x: 910, y: 680, width: CANVAS_WIDTH - 910, height: 1580 - 680 },
  bottom: { x: 0, y: 1460, width: CANVAS_WIDTH, height: CANVAS_HEIGHT - 1460 },
} as const satisfies Record<"top" | "right" | "bottom", SafeRect>;

export const TIKTOK_SAFE_BOUNDS = {
  top: 220,
  bottom: 1460,
  left: 44,
  /** Safe right boundary across the entire vertical height (clears right rail) */
  right: 910,
  /** Extended right boundary allowed only strictly above y=680 */
  upperRight: 1036,
  rightRailStartY: 680,
  width: 910 - 44, // 866px
  height: 1460 - 220, // 1240px
  /** Center of the bottom-left beg kuning card (for yellow_basket_cue arrows) */
  yellowBasketTarget: { x: 210, y: 1515 },
} as const;

export function rectsOverlap(a: SafeRect, b: SafeRect): boolean {
  return (
    a.x < b.x + b.width &&
    a.x + a.width > b.x &&
    a.y < b.y + b.height &&
    a.y + a.height > b.y
  );
}

/**
 * Returns true if the given 1080x1920 rectangle overlaps ANY TikTok Shop dead zone.
 */
export function intersectsDeadZone(rect: SafeRect): boolean {
  return (
    rectsOverlap(rect, TIKTOK_DEAD_ZONES.top) ||
    rectsOverlap(rect, TIKTOK_DEAD_ZONES.right) ||
    rectsOverlap(rect, TIKTOK_DEAD_ZONES.bottom)
  );
}

/**
 * Validates that a rectangle lies 100% inside the TikTok Shop safe area
 * with zero dead-zone overlap and within canvas boundaries.
 */
export function isRectInSafeZone(rect: SafeRect): boolean {
  if (rect.width < 0 || rect.height < 0) return false;
  if (rect.x < 0 || rect.y < 0) return false;
  if (rect.x + rect.width > CANVAS_WIDTH) return false;
  if (rect.y + rect.height > CANVAS_HEIGHT) return false;
  return !intersectsDeadZone(rect);
}

/**
 * Deterministically clamps a 1080x1920 overlay rectangle into the TikTok Shop safe zone
 * so text, callouts, badges, and cards NEVER clip into dead zones.
 */
export function clampRectToSafeZone(
  rect: SafeRect,
  margin = 12,
): SafeRect {
  const minX = TIKTOK_SAFE_BOUNDS.left;
  const minY = TIKTOK_SAFE_BOUNDS.top + margin;
  const maxBottom = TIKTOK_SAFE_BOUNDS.bottom - margin;

  const maxH = Math.max(0, maxBottom - minY);
  const height = Math.min(rect.height, maxH);
  const y = Math.min(Math.max(rect.y, minY), maxBottom - height);

  const touchesRightRailBand = y + height > TIKTOK_DEAD_ZONES.right.y;
  const maxRight = touchesRightRailBand
    ? TIKTOK_SAFE_BOUNDS.right - margin
    : TIKTOK_SAFE_BOUNDS.upperRight - margin;

  const maxW = Math.max(0, maxRight - minX);
  const width = Math.min(rect.width, maxW);
  const x = Math.min(Math.max(rect.x, minX), maxRight - width);

  return { x, y, width, height };
}
