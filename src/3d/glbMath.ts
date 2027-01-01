import type { Stage3DModelConfig, Vec3 } from "../schema/projectSchema";

/** Target world-unit maximum bounding dimension for auto-normalized .glb models */
export const GLB_NORMALIZED_EXTENT = 1.95;

export type ResolvedGlbModelConfig = {
  readonly scale: number;
  readonly position: Vec3;
  readonly rotation_deg: Vec3;
  readonly turntable_deg: number;
  readonly explode_strength: number;
  readonly float_amp: number;
  readonly env_intensity: number;
};

export const DEFAULT_GLB_MODEL_CONFIG: ResolvedGlbModelConfig = {
  scale: 1,
  position: [0, 0, 0],
  rotation_deg: [0, 0, 0],
  turntable_deg: 0,
  explode_strength: 0,
  float_amp: 0,
  env_intensity: 1.15,
};

export type GlbFrameTransform = {
  readonly position: Vec3;
  readonly rotationRad: Vec3;
  readonly scale: number;
  /** Normalized 0..1 explode envelope multiplied by explode_strength */
  readonly explodeOffset: number;
};

const DEG2RAD = Math.PI / 180;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

/**
 * Resolves optional `Stage3DModelConfig` overrides with clean studio defaults.
 */
export function resolveGlbModelConfig(
  config?: Stage3DModelConfig,
): ResolvedGlbModelConfig {
  return {
    scale: config?.scale ?? DEFAULT_GLB_MODEL_CONFIG.scale,
    position: config?.position ?? DEFAULT_GLB_MODEL_CONFIG.position,
    rotation_deg: config?.rotation_deg ?? DEFAULT_GLB_MODEL_CONFIG.rotation_deg,
    turntable_deg:
      config?.turntable_deg ?? DEFAULT_GLB_MODEL_CONFIG.turntable_deg,
    explode_strength:
      config?.explode_strength ?? DEFAULT_GLB_MODEL_CONFIG.explode_strength,
    float_amp: config?.float_amp ?? DEFAULT_GLB_MODEL_CONFIG.float_amp,
    env_intensity:
      config?.env_intensity ?? DEFAULT_GLB_MODEL_CONFIG.env_intensity,
  };
}

/**
 * Deterministic smooth explode envelope in `[0, 1]` over normalized slide progress `t` (0..1).
 * Starts assembled at `t = 0`, peaks smoothly at `t = 0.5`, and reassembles cleanly at `t = 1`.
 */
export function computeExplodeFactor(progress: number): number {
  const t = clamp(progress, 0, 1);
  const s = Math.sin(t * Math.PI);
  const val = s * s;
  return val < 1e-9 ? 0 : val;
}

/**
 * Computes deterministic per-frame root transform & explode distance for a `.glb` product model.
 */
export function computeGlbFrameTransform(
  progress: number,
  config?: Stage3DModelConfig,
): GlbFrameTransform {
  const resolved = resolveGlbModelConfig(config);
  const t = clamp(progress, 0, 1);

  const floatY =
    resolved.float_amp !== 0
      ? Math.sin(t * Math.PI * 2) * resolved.float_amp
      : 0;

  const rx = resolved.rotation_deg[0] * DEG2RAD;
  const ry = (resolved.rotation_deg[1] + resolved.turntable_deg * t) * DEG2RAD;
  const rz = resolved.rotation_deg[2] * DEG2RAD;

  const explodeOffset =
    resolved.explode_strength > 0
      ? computeExplodeFactor(t) * resolved.explode_strength
      : 0;

  return {
    position: [
      resolved.position[0],
      resolved.position[1] + floatY,
      resolved.position[2],
    ],
    rotationRad: [rx, ry, rz],
    scale: resolved.scale,
    explodeOffset,
  };
}

/**
 * Computes auto-normalization scale factor to fit a model's max dimension to `GLB_NORMALIZED_EXTENT` (~1.95 world units).
 */
export function computeAutoNormalizeScale(
  sizeX: number,
  sizeY: number,
  sizeZ: number,
  targetExtent: number = GLB_NORMALIZED_EXTENT,
): number {
  const maxDim = Math.max(Math.abs(sizeX), Math.abs(sizeY), Math.abs(sizeZ));
  if (!Number.isFinite(maxDim) || maxDim <= 1e-5) {
    return 1;
  }
  return targetExtent / maxDim;
}
