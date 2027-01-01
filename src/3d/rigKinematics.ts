import {
  RIG_JOINT_NAMES,
  type HighlightTone,
  type HighlightZoneItem,
  type JointRotationInput,
  type RigAnchor,
  type RigKeyframe,
  type RigJointName,
  type Vec3,
} from "../schema/projectSchema";
import type { AvatarTransform } from "./avatars/avatarTransform";

export const HIGHLIGHT_STRAIN_COLOR = "#E63946";
export const HIGHLIGHT_ALIGNED_COLOR = "#22C55E";
export const HIGHLIGHT_DEFAULT_ACCENT = "#38BDF8";

export type Vec3Tuple = readonly [number, number, number];
export type ResolvedRigPose = Record<RigJointName, Vec3Tuple>;

export type ResolvedHighlight = {
  readonly color: string;
  readonly intensity: number;
};

/**
 * Shared local anatomical offsets (in Three.js scene units) used by both
 * `WireframeBody` and forward kinematics so attached props (`cable`, `dangling_strap`)
 * track moving joints with millimeter precision.
 */
export const RIG_BONE_OFFSETS = {
  waist: [0, -0.02, 0] as Vec3Tuple,
  spine: [0, 0.04, 0] as Vec3Tuple,
  neck: [0, 1.08, 0] as Vec3Tuple,
  shoulderL: [-0.6, 0.9, 0] as Vec3Tuple,
  shoulderR: [0.6, 0.9, 0] as Vec3Tuple,
  elbowL: [-0.08, -0.62, 0] as Vec3Tuple,
  elbowR: [0.08, -0.62, 0] as Vec3Tuple,
  wristL: [0, -0.56, 0] as Vec3Tuple,
  wristR: [0, -0.56, 0] as Vec3Tuple,
  handL: [0, -0.14, 0] as Vec3Tuple,
  handR: [0, -0.14, 0] as Vec3Tuple,
  hipL: [-0.22, -0.28, 0] as Vec3Tuple,
  hipR: [0.22, -0.28, 0] as Vec3Tuple,
  kneeL: [0, -0.74, 0] as Vec3Tuple,
  kneeR: [0, -0.74, 0] as Vec3Tuple,
} as const;

export const DEFAULT_RIG_POSE: ResolvedRigPose = {
  spine: [0, 0, 0],
  neck: [0, 0, 0],
  shoulderL: [0, 0, 0],
  shoulderR: [0, 0, 0],
  elbowL: [0, 0, 0],
  elbowR: [0, 0, 0],
  wristL: [0, 0, 0],
  wristR: [0, 0, 0],
  hipL: [0, 0, 0],
  hipR: [0, 0, 0],
  kneeL: [0, 0, 0],
  kneeR: [0, 0, 0],
};

export function degToRad(deg: number): number {
  return (deg * Math.PI) / 180;
}

export function normalizeJointRotation(
  input: JointRotationInput | undefined,
): Vec3Tuple {
  if (input === undefined) return [0, 0, 0];
  if (typeof input === "number") {
    return [Number.isFinite(input) ? input : 0, 0, 0];
  }
  return [
    Number.isFinite(input[0]) ? input[0] : 0,
    Number.isFinite(input[1]) ? input[1] : 0,
    Number.isFinite(input[2]) ? input[2] : 0,
  ];
}

function easeInOutSine(t: number): number {
  const c = Math.max(0, Math.min(1, t));
  return -(Math.cos(Math.PI * c) - 1) / 2;
}

function lerpVec3(a: Vec3Tuple, b: Vec3Tuple, t: number): Vec3Tuple {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ];
}

function poseFromKeyframe(kf: RigKeyframe): ResolvedRigPose {
  const out = { ...DEFAULT_RIG_POSE };
  for (const name of RIG_JOINT_NAMES) {
    out[name] = normalizeJointRotation(kf.joints[name]);
  }
  return out;
}

/**
 * Smoothly interpolates JSON `rig_keyframes` at normalized Remotion progress `0..1`.
 * Supports seamless looping when any keyframe specifies `loop: true`.
 */
export function interpolateRigKeyframes(
  keyframes: readonly RigKeyframe[] | undefined,
  progress: number,
): ResolvedRigPose {
  if (!keyframes || keyframes.length === 0) {
    return { ...DEFAULT_RIG_POSE };
  }

  const sorted = [...keyframes].sort((a, b) => a.t - b.t);
  if (sorted.length === 1) {
    return poseFromKeyframe(sorted[0]);
  }

  const shouldLoop = sorted.some((k) => Boolean(k.loop));
  const rawT = Number.isFinite(progress) ? progress : 0;
  const t = shouldLoop
    ? ((rawT % 1) + 1) % 1
    : Math.max(0, Math.min(1, rawT));

  // Before first keyframe
  if (t <= sorted[0].t) {
    if (shouldLoop && sorted[0].t > 0) {
      const last = sorted[sorted.length - 1];
      const first = sorted[0];
      const span = 1 - last.t + first.t;
      const localT = span > 1e-6 ? (1 - last.t + t) / span : 0;
      const eased = easeInOutSine(localT);
      const pA = poseFromKeyframe(last);
      const pB = poseFromKeyframe(first);
      const out = { ...DEFAULT_RIG_POSE };
      for (const j of RIG_JOINT_NAMES) {
        out[j] = lerpVec3(pA[j], pB[j], eased);
      }
      return out;
    }
    return poseFromKeyframe(sorted[0]);
  }

  // After last keyframe
  const last = sorted[sorted.length - 1];
  if (t >= last.t) {
    if (shouldLoop && last.t < 1) {
      const first = sorted[0];
      const span = 1 - last.t + first.t;
      const localT = span > 1e-6 ? (t - last.t) / span : 1;
      const eased = easeInOutSine(localT);
      const pA = poseFromKeyframe(last);
      const pB = poseFromKeyframe(first);
      const out = { ...DEFAULT_RIG_POSE };
      for (const j of RIG_JOINT_NAMES) {
        out[j] = lerpVec3(pA[j], pB[j], eased);
      }
      return out;
    }
    return poseFromKeyframe(last);
  }

  // Inside bracketing segment [sorted[i], sorted[i+1]]
  for (let i = 0; i < sorted.length - 1; i += 1) {
    const kA = sorted[i];
    const kB = sorted[i + 1];
    if (t >= kA.t && t <= kB.t) {
      const span = kB.t - kA.t;
      const localT = span > 1e-6 ? (t - kA.t) / span : 1;
      const eased = easeInOutSine(localT);
      const pA = poseFromKeyframe(kA);
      const pB = poseFromKeyframe(kB);
      const out = { ...DEFAULT_RIG_POSE };
      for (const j of RIG_JOINT_NAMES) {
        out[j] = lerpVec3(pA[j], pB[j], eased);
      }
      return out;
    }
  }

  return poseFromKeyframe(last);
}

/**
 * Resolves `highlight_zones` into per-anatomical-part glow color & intensity.
 * Bilateral names (e.g. `"tricep"`, `"lateral_delt"`, `"wrist"`) highlight both sides.
 */
export function resolveHighlightZoneMap(
  zones: readonly HighlightZoneItem[] | undefined,
  defaultTone: HighlightTone = "target",
  accentColor: string = HIGHLIGHT_DEFAULT_ACCENT,
): Record<string, ResolvedHighlight> {
  const map: Record<string, ResolvedHighlight> = {};
  if (!zones || zones.length === 0) return map;

  const toneToColor = (tone: HighlightTone): string => {
    if (tone === "aligned" || tone === "locked") return HIGHLIGHT_ALIGNED_COLOR;
    if (tone === "accent") return accentColor;
    return HIGHLIGHT_STRAIN_COLOR;
  };

  const expandZone = (zone: string): string[] => {
    switch (zone) {
      case "tricep":
        return ["tricepL", "tricepR"];
      case "bicep":
        return ["bicepL", "bicepR"];
      case "lateral_delt":
        return ["lateral_deltL", "lateral_deltR"];
      case "shoulder":
        return ["shoulderL", "shoulderR"];
      case "wrist":
        return ["wristL", "wristR"];
      case "forearm":
        return ["forearmL", "forearmR"];
      case "hip":
        return ["hipL", "hipR"];
      case "quad":
        return ["quadL", "quadR"];
      case "knee":
        return ["kneeL", "kneeR"];
      default:
        return [zone];
    }
  };

  for (const item of zones) {
    if (typeof item === "string") {
      const resolved: ResolvedHighlight = {
        color: toneToColor(defaultTone),
        intensity: 1,
      };
      for (const key of expandZone(item)) {
        map[key] = resolved;
      }
    } else {
      const resolved: ResolvedHighlight = {
        color: item.color ?? toneToColor(item.tone ?? defaultTone),
        intensity: item.intensity ?? 1,
      };
      for (const key of expandZone(item.zone)) {
        map[key] = resolved;
      }
    }
  }

  return map;
}

// ---------------------------------------------------------------------------
// Exact 3D Forward Kinematics (matches Three.js default Euler "XYZ" = Rx*Ry*Rz)
// ---------------------------------------------------------------------------

type Mat3 = readonly [
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
  number,
];

type Transform3D = {
  readonly pos: Vec3Tuple;
  readonly rot: Mat3;
  readonly scale: number;
};

function eulerXYZMat3(rx: number, ry: number, rz: number): Mat3 {
  const cx = Math.cos(rx);
  const sx = Math.sin(rx);
  const cy = Math.cos(ry);
  const sy = Math.sin(ry);
  const cz = Math.cos(rz);
  const sz = Math.sin(rz);

  // Exact Three.js Matrix4.makeRotationFromEuler("XYZ") upper 3x3
  const ae = cx * cz;
  const af = cx * sz;
  const be = sx * cz;
  const bf = sx * sz;

  return [
    cy * cz,
    -cy * sz,
    sy,
    af + be * sy,
    ae - bf * sy,
    -sx * cy,
    bf - ae * sy,
    be + af * sy,
    cx * cy,
  ];
}

function mulMat3(a: Mat3, b: Mat3): Mat3 {
  return [
    a[0] * b[0] + a[1] * b[3] + a[2] * b[6],
    a[0] * b[1] + a[1] * b[4] + a[2] * b[7],
    a[0] * b[2] + a[1] * b[5] + a[2] * b[8],
    a[3] * b[0] + a[4] * b[3] + a[5] * b[6],
    a[3] * b[1] + a[4] * b[4] + a[5] * b[7],
    a[3] * b[2] + a[4] * b[5] + a[5] * b[8],
    a[6] * b[0] + a[7] * b[3] + a[8] * b[6],
    a[6] * b[1] + a[7] * b[4] + a[8] * b[7],
    a[6] * b[2] + a[7] * b[5] + a[8] * b[8],
  ];
}

function mulMat3Vec3(m: Mat3, v: Vec3Tuple): Vec3Tuple {
  return [
    m[0] * v[0] + m[1] * v[1] + m[2] * v[2],
    m[3] * v[0] + m[4] * v[1] + m[5] * v[2],
    m[6] * v[0] + m[7] * v[1] + m[8] * v[2],
  ];
}

function childTransform(
  parent: Transform3D,
  localOffset: Vec3Tuple,
  localEulerRad: Vec3Tuple,
): Transform3D {
  const scaledOffset: Vec3Tuple = [
    localOffset[0] * parent.scale,
    localOffset[1] * parent.scale,
    localOffset[2] * parent.scale,
  ];
  const worldDelta = mulMat3Vec3(parent.rot, scaledOffset);
  const pos: Vec3Tuple = [
    parent.pos[0] + worldDelta[0],
    parent.pos[1] + worldDelta[1],
    parent.pos[2] + worldDelta[2],
  ];
  const localRot = eulerXYZMat3(
    localEulerRad[0],
    localEulerRad[1],
    localEulerRad[2],
  );
  return {
    pos,
    rot: mulMat3(parent.rot, localRot),
    scale: parent.scale,
  };
}

function jointDegToRad(v: Vec3Tuple): Vec3Tuple {
  return [degToRad(v[0]), degToRad(v[1]), degToRad(v[2])];
}

/**
 * Computes exact 3D world positions for every rig anchor (`spine`, `waist`, `shoulderL/R`,
 * `elbowL/R`, `wristL/R`, `handL/R`, `hipL/R`, `kneeL/R`) matching `WireframeBody`.
 */
export function computeRigAnchorWorldPositions(
  pose: ResolvedRigPose,
  rootTransform: AvatarTransform,
): Record<RigAnchor, Vec3Tuple> {
  const root: Transform3D = {
    pos: rootTransform.position,
    rot: eulerXYZMat3(
      rootTransform.rotation[0],
      rootTransform.rotation[1],
      rootTransform.rotation[2],
    ),
    scale: rootTransform.scale,
  };

  const waist = childTransform(root, RIG_BONE_OFFSETS.waist, [0, 0, 0]);
  const spine = childTransform(
    root,
    RIG_BONE_OFFSETS.spine,
    jointDegToRad(pose.spine),
  );
  const neck = childTransform(
    spine,
    RIG_BONE_OFFSETS.neck,
    jointDegToRad(pose.neck),
  );

  const shoulderL = childTransform(
    spine,
    RIG_BONE_OFFSETS.shoulderL,
    jointDegToRad(pose.shoulderL),
  );
  const elbowL = childTransform(
    shoulderL,
    RIG_BONE_OFFSETS.elbowL,
    jointDegToRad(pose.elbowL),
  );
  const wristL = childTransform(
    elbowL,
    RIG_BONE_OFFSETS.wristL,
    jointDegToRad(pose.wristL),
  );
  const handL = childTransform(wristL, RIG_BONE_OFFSETS.handL, [0, 0, 0]);

  const shoulderR = childTransform(
    spine,
    RIG_BONE_OFFSETS.shoulderR,
    jointDegToRad(pose.shoulderR),
  );
  const elbowR = childTransform(
    shoulderR,
    RIG_BONE_OFFSETS.elbowR,
    jointDegToRad(pose.elbowR),
  );
  const wristR = childTransform(
    elbowR,
    RIG_BONE_OFFSETS.wristR,
    jointDegToRad(pose.wristR),
  );
  const handR = childTransform(wristR, RIG_BONE_OFFSETS.handR, [0, 0, 0]);

  const hipL = childTransform(
    root,
    RIG_BONE_OFFSETS.hipL,
    jointDegToRad(pose.hipL),
  );
  const kneeL = childTransform(
    hipL,
    RIG_BONE_OFFSETS.kneeL,
    jointDegToRad(pose.kneeL),
  );

  const hipR = childTransform(
    root,
    RIG_BONE_OFFSETS.hipR,
    jointDegToRad(pose.hipR),
  );
  const kneeR = childTransform(
    hipR,
    RIG_BONE_OFFSETS.kneeR,
    jointDegToRad(pose.kneeR),
  );

  return {
    world: [0, 0, 0],
    waist: waist.pos,
    spine: spine.pos,
    neck: neck.pos,
    shoulderL: shoulderL.pos,
    shoulderR: shoulderR.pos,
    elbowL: elbowL.pos,
    elbowR: elbowR.pos,
    wristL: wristL.pos,
    wristR: wristR.pos,
    handL: handL.pos,
    handR: handR.pos,
    hipL: hipL.pos,
    hipR: hipR.pos,
    kneeL: kneeL.pos,
    kneeR: kneeR.pos,
  };
}

// ---------------------------------------------------------------------------
// Deterministic Frame-Based Damped Pendulum Physics for `dangling_strap`
// ---------------------------------------------------------------------------

export type DanglingStrapSimulation = {
  /** World-space spine points from anchor (index 0) to strap tip (index segments) */
  readonly points: readonly Vec3Tuple[];
  readonly angleX: number;
  readonly angleZ: number;
  readonly angularVelocityX: number;
  readonly angularVelocityZ: number;
};

export type DanglingStrapOptions = {
  readonly length?: number;
  readonly segments?: number;
  readonly damping?: number;
  readonly gravity?: number;
};

/**
 * Integrates a deterministic fixed-timestep damped pendulum from frame `0..currentFrame`
 * driven by the anchor joint's exact frame-to-frame velocity/acceleration + gravity.
 *
 * Guarantees bit-identical ribbon positions across random seeks and parallel workers
 * with zero `requestAnimationFrame` drift or render jitter.
 */
export function simulateDanglingStrap(
  currentFrame: number,
  fps: number,
  sampleAnchor: (frame: number) => Vec3Tuple,
  options: DanglingStrapOptions = {},
): DanglingStrapSimulation {
  const safeFps = Math.max(1, fps);
  const dt = 1 / safeFps;
  const targetFrame = Math.max(0, Math.round(currentFrame));
  const length = Math.max(0.1, options.length ?? 0.52);
  const segments = Math.max(3, Math.min(24, Math.round(options.segments ?? 10)));
  const damping = Math.max(0.05, options.damping ?? 0.62);
  const gravity = Math.max(0.5, options.gravity ?? 9.81);

  let thetaX = 0;
  let omegaX = 0;
  let thetaZ = 0;
  let omegaZ = 0;

  let prev2 = sampleAnchor(0);
  let prev1 = prev2;
  let curr = prev2;

  const MAX_ACCEL = 18;
  const MAX_ANGLE = 1.12; // ~64 deg max natural whip

  for (let f = 1; f <= targetFrame; f += 1) {
    curr = sampleAnchor(f);
    // Finite-difference anchor acceleration + gentle velocity drag coupling
    const vx = (curr[0] - prev1[0]) / dt;
    const vz = (curr[2] - prev1[2]) / dt;
    const rawAx = (curr[0] - 2 * prev1[0] + prev2[0]) / (dt * dt);
    const rawAz = (curr[2] - 2 * prev1[2] + prev2[2]) / (dt * dt);

    const ax = Math.max(-MAX_ACCEL, Math.min(MAX_ACCEL, rawAx + vx * 1.4));
    const az = Math.max(-MAX_ACCEL, Math.min(MAX_ACCEL, rawAz + vz * 1.4));

    const alphaX =
      -(gravity / length) * Math.sin(thetaX) -
      (ax / length) * Math.cos(thetaX) -
      damping * omegaX * 2.4;
    const alphaZ =
      -(gravity / length) * Math.sin(thetaZ) -
      (az / length) * Math.cos(thetaZ) -
      damping * omegaZ * 2.4;

    omegaX += alphaX * dt;
    omegaZ += alphaZ * dt;
    thetaX = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, thetaX + omegaX * dt));
    thetaZ = Math.max(-MAX_ANGLE, Math.min(MAX_ANGLE, thetaZ + omegaZ * dt));

    prev2 = prev1;
    prev1 = curr;
  }

  const anchorPos = sampleAnchor(targetFrame);
  const points: Vec3Tuple[] = [];
  const lagX = Math.max(-0.45, Math.min(0.45, -omegaX * 0.06));
  const lagZ = Math.max(-0.45, Math.min(0.45, -omegaZ * 0.06));

  let px = anchorPos[0];
  let py = anchorPos[1];
  let pz = anchorPos[2];
  points.push([px, py, pz]);

  const segLen = length / segments;
  for (let i = 1; i <= segments; i += 1) {
    const frac = i / segments;
    const localThetaX = thetaX + lagX * frac * frac;
    const localThetaZ = thetaZ + lagZ * frac * frac;

    const dx = segLen * Math.sin(localThetaX);
    const dz = segLen * Math.sin(localThetaZ);
    const horizSq = dx * dx + dz * dz;
    const dy = -Math.sqrt(Math.max(segLen * segLen * 0.16, segLen * segLen - horizSq));

    px += dx;
    py += dy;
    pz += dz;
    points.push([px, py, pz]);
  }

  return {
    points,
    angleX: thetaX,
    angleZ: thetaZ,
    angularVelocityX: omegaX,
    angularVelocityZ: omegaZ,
  };
}

/**
 * Helper to resolve a prop's world anchor position with optional local offset.
 */
export function resolvePropWorldOrigin(
  anchor: RigAnchor,
  anchors: Record<RigAnchor, Vec3Tuple>,
  offset?: Vec3,
): Vec3Tuple {
  const base = anchors[anchor] ?? [0, 0, 0];
  if (!offset) return base;
  return [base[0] + offset[0], base[1] + offset[1], base[2] + offset[2]];
}
