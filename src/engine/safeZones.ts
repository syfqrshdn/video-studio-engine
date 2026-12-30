/**
 * Exact TikTok 9:16 (1080x1920) safe-zone geometry.
 *
 * All critical headlines, callouts, badges, and focal product visuals
 * must stay inside [left..right] x [top..bottom]:
 *   - top    >= 270px  (clears status bar + Following/For You header)
 *   - bottom <= 1498px (clears captions, audio bar, and TikTok Shop anchor)
 *   - left   >= 60px   (clears bezel / curved edge)
 *   - right  <= 907px  (clears right-rail avatar, like, comment, bookmark, share)
 */

export const CANVAS_WIDTH = 1080;
export const CANVAS_HEIGHT = 1920;
export const STUDIO_FPS = 60;

export const TIKTOK_SAFE_ZONE = {
  top: 270,
  bottom: 1498,
  left: 60,
  right: 907,
  width: 907 - 60, // 847px
  height: 1498 - 270, // 1228px
  rightUnsafeWidth: CANVAS_WIDTH - 907, // 173px
  bottomUnsafeHeight: CANVAS_HEIGHT - 1498, // 422px
} as const;

export type BoundingRect = {
  readonly x: number;
  readonly y: number;
  readonly width: number;
  readonly height: number;
};

/**
 * Checks whether a canvas-space rectangle is fully enclosed inside the
 * TikTok 9:16 safe zone.
 */
export const isRectInSafeZone = (rect: BoundingRect): boolean => {
  return (
    rect.x >= TIKTOK_SAFE_ZONE.left &&
    rect.y >= TIKTOK_SAFE_ZONE.top &&
    rect.x + rect.width <= TIKTOK_SAFE_ZONE.right &&
    rect.y + rect.height <= TIKTOK_SAFE_ZONE.bottom
  );
};
