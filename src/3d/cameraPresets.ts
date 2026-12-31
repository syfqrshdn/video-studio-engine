import type { Stage3DCameraPreset } from "../schema/projectSchema";

/**
 * Maximum yaw/pitch angle (in degrees) for `stage_3d` camera motion so 2.5D
 * displaced depth-mesh edges never over-stretch or reveal disocclusion tears.
 */
export const MAX_STAGE_3D_ANGLE_DEG = 22;

export type Stage3DCameraPose = {
  readonly yawDeg: number;
  readonly pitchDeg: number;
  readonly distance: number;
  readonly position: readonly [number, number, number];
  readonly target: readonly [number, number, number];
};

export function clampStage3DAngleDeg(deg: number): number {
  if (!Number.isFinite(deg)) return 0;
  return Math.max(-MAX_STAGE_3D_ANGLE_DEG, Math.min(MAX_STAGE_3D_ANGLE_DEG, deg));
}

function easeInOutSine(t: number): number {
  const clamped = Math.max(0, Math.min(1, t));
  return -(Math.cos(Math.PI * clamped) - 1) / 2;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

/**
 * Computes a deterministic Three.js camera pose strictly from normalized Remotion
 * frame progress (`0..1`), enforcing max ±22° yaw/pitch across all presets.
 */
export function computeStage3DCameraPose(
  preset: Stage3DCameraPreset,
  progress: number,
): Stage3DCameraPose {
  const t = Math.max(0, Math.min(1, Number.isFinite(progress) ? progress : 0));
  const eased = easeInOutSine(t);

  let rawYaw = 0;
  let rawPitch = 0;
  let distance = 4.6;

  if (preset === "orbit_gentle") {
    rawYaw = lerp(-18, 18, eased);
    rawPitch = Math.sin(t * Math.PI) * 7 - 2;
    distance = 4.65;
  } else if (preset === "dolly_in") {
    rawYaw = lerp(-7, 6, eased);
    rawPitch = lerp(4, -2, eased);
    distance = lerp(5.25, 4.15, eased);
  } else {
    // tilt_reveal (default): gentle hero pitch + yaw reveal
    rawYaw = lerp(-12, 12, eased);
    rawPitch = lerp(11, -5, eased);
    distance = lerp(4.85, 4.45, eased);
  }

  const yawDeg = clampStage3DAngleDeg(rawYaw);
  const pitchDeg = clampStage3DAngleDeg(rawPitch);

  const yawRad = (yawDeg * Math.PI) / 180;
  const pitchRad = (pitchDeg * Math.PI) / 180;

  const cosPitch = Math.cos(pitchRad);
  const x = distance * Math.sin(yawRad) * cosPitch;
  const y = distance * Math.sin(pitchRad);
  const z = distance * Math.cos(yawRad) * cosPitch;

  return {
    yawDeg,
    pitchDeg,
    distance,
    position: [x, y, z],
    target: [0, 0, 0],
  };
}
