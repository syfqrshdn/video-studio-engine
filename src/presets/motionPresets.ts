import type { MotionPreset } from "../schema/projectSchema";

/**
 * Hard fidelity ceiling from AGENTS.md Invariant #1:
 * 3D perspective tilt MUST NEVER exceed 4 degrees so product texture stays authentic.
 */
export const MAX_TILT_DEG = 4 as const;

export function clampTiltDegrees(deg: number): number {
  return Math.max(-MAX_TILT_DEG, Math.min(MAX_TILT_DEG, deg));
}

export type MotionPresetProfile = {
  readonly id: MotionPreset;
  readonly label: string;
  readonly description: string;
  readonly springDamping: number;
  readonly springStiffness: number;
  readonly maxTiltDeg: number;
  readonly cameraScaleDrift: number;
  readonly shakeAmplitudePx: number;
  readonly whipDurationFrames: number;
  readonly rackFocusMaxBlurPx: number;
};

export const MOTION_PRESETS: Record<MotionPreset, MotionPresetProfile> = {
  sleek_tech: {
    id: "sleek_tech",
    label: "Sleek Tech",
    description: "Critically damped studio motion, subtle 2.4° tilt, crisp specular sweep.",
    springDamping: 22,
    springStiffness: 170,
    maxTiltDeg: 2.4,
    cameraScaleDrift: 0.035,
    shakeAmplitudePx: 4,
    whipDurationFrames: 7,
    rackFocusMaxBlurPx: 10,
  },
  punchy_tiktok: {
    id: "punchy_tiktok",
    label: "Punchy TikTok",
    description: "Snappy scroll-stopping entries, 3.6° tilt, micro-shake hits, whip cuts.",
    springDamping: 15,
    springStiffness: 260,
    maxTiltDeg: 3.6,
    cameraScaleDrift: 0.055,
    shakeAmplitudePx: 9,
    whipDurationFrames: 6,
    rackFocusMaxBlurPx: 12,
  },
  clean_camera: {
    id: "clean_camera",
    label: "Clean Camera",
    description: "Pure optical drift with Cinema FX disabled by default for maximum realism.",
    springDamping: 26,
    springStiffness: 150,
    maxTiltDeg: 0,
    cameraScaleDrift: 0.025,
    shakeAmplitudePx: 0,
    whipDurationFrames: 0,
    rackFocusMaxBlurPx: 0,
  },
};

export function getMotionPresetProfile(
  preset: MotionPreset,
): MotionPresetProfile {
  return MOTION_PRESETS[preset];
}
