import type {
  Stage3DAvatar,
  Stage3DAvatarPosition,
} from "../../schema/projectSchema";

export const AVATAR_CHARCOAL = "#121316";
export const AVATAR_ACCENT_EDGE = "#E63946";
export const AVATAR_SUBTLE_EDGE = "#94A3B8";

export type AvatarTransform = {
  readonly position: readonly [number, number, number];
  readonly rotation: readonly [number, number, number];
  readonly scale: number;
};

/**
 * Computes deterministic world placement for wireframe avatar rigs relative to
 * the 2.5D product depth plane (centered at [0, 0, 0]).
 */
export function resolveAvatarTransform(
  avatar: Stage3DAvatar,
  avatarPosition: Stage3DAvatarPosition,
  progress: number,
): AvatarTransform {
  const t = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const subtleBreathY = Math.sin(t * Math.PI * 2) * 0.03;
  const subtleYaw = Math.sin(t * Math.PI) * 0.06;

  if (avatar === "wireframe_hand") {
    switch (avatarPosition) {
      case "holding":
        return {
          position: [0.0, -0.78 + subtleBreathY, -0.32],
          rotation: [0.22, -0.18 + subtleYaw, 0.05],
          scale: 1.05,
        };
      case "left":
        return {
          position: [-1.18, -0.35 + subtleBreathY, -0.45],
          rotation: [0.12, 0.34 + subtleYaw, -0.22],
          scale: 0.95,
        };
      case "right":
        return {
          position: [1.18, -0.35 + subtleBreathY, -0.45],
          rotation: [0.12, -0.34 - subtleYaw, 0.22],
          scale: 0.95,
        };
      case "behind":
      default:
        return {
          position: [0.0, -0.52 + subtleBreathY, -0.82],
          rotation: [0.15, subtleYaw, 0],
          scale: 1.15,
        };
    }
  }

  // wireframe_body (proportioned mannequin torso for fit/scale demos)
  switch (avatarPosition) {
    case "holding":
      return {
        position: [0.0, -0.18 + subtleBreathY, -0.72],
        rotation: [0, subtleYaw, 0],
        scale: 1.0,
      };
    case "left":
      return {
        position: [-1.25, -0.22 + subtleBreathY, -0.85],
        rotation: [0, 0.28 + subtleYaw, 0],
        scale: 0.92,
      };
    case "right":
      return {
        position: [1.25, -0.22 + subtleBreathY, -0.85],
        rotation: [0, -0.28 - subtleYaw, 0],
        scale: 0.92,
      };
    case "behind":
    default:
      return {
        position: [0.0, -0.2 + subtleBreathY, -0.95],
        rotation: [0, subtleYaw, 0],
        scale: 1.05,
      };
  }
}
