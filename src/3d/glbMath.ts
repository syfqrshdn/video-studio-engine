import type {
  Stage3DModelConfig,
  Stage3DModelFramingMode,
  Vec3,
} from "../schema/projectSchema";

/** Target world-unit maximum bounding dimension for auto-normalized .glb models */
export const GLB_NORMALIZED_EXTENT = 1.95;

/** Option 2 "Centered Commercial Studio" dark-slate backdrop colors */
export const COMMERCIAL_STUDIO_BG_INNER = "#161B22";
export const COMMERCIAL_STUDIO_BG_OUTER = "#0D1117";
export const COMMERCIAL_STUDIO_BACKDROP_GRADIENT = `radial-gradient(circle at 50% 44%, ${COMMERCIAL_STUDIO_BG_INNER} 0%, ${COMMERCIAL_STUDIO_BG_OUTER} 78%)`;

export type ResolvedGlbModelConfig = {
  readonly scale: number;
  readonly position: Vec3;
  readonly rotation_deg: Vec3;
  readonly turntable_deg: number;
  readonly explode_strength: number;
  readonly float_amp: number;
  readonly env_intensity: number;
  readonly focus_offset: Vec3;
  readonly framing_mode: Stage3DModelFramingMode;
  readonly macro_zoom: number;
};

export const DEFAULT_GLB_MODEL_CONFIG: ResolvedGlbModelConfig = {
  scale: 1,
  position: [0, 0, 0],
  rotation_deg: [0, 0, 0],
  turntable_deg: 0,
  explode_strength: 0,
  float_amp: 0,
  env_intensity: 1.45,
  focus_offset: [0, 0, 0],
  framing_mode: "center_mass",
  macro_zoom: 1,
};

export type GlbFrameTransform = {
  readonly position: Vec3;
  readonly rotationRad: Vec3;
  readonly scale: number;
  /** Smooth macro zoom multiplier applied on top of base scale (1.0 when macro_zoom is unset) */
  readonly macroZoomScale: number;
  /** Normalized 0..1 explode envelope multiplied by explode_strength */
  readonly explodeOffset: number;
};

export type SpecularSweepLightState = {
  readonly position: Vec3;
  readonly intensity: number;
};

export type WeightedPoint3D = {
  readonly x: number;
  readonly y: number;
  readonly z: number;
  readonly weight: number;
};

const DEG2RAD = Math.PI / 180;

function clamp(value: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, value));
}

function smoothstep01(t: number): number {
  const c = clamp(t, 0, 1);
  return c * c * (3 - 2 * c);
}

/**
 * Resolves optional `Stage3DModelConfig` overrides with commercial studio defaults.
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
    focus_offset: config?.focus_offset ?? DEFAULT_GLB_MODEL_CONFIG.focus_offset,
    framing_mode: config?.framing_mode ?? DEFAULT_GLB_MODEL_CONFIG.framing_mode,
    macro_zoom: config?.macro_zoom ?? DEFAULT_GLB_MODEL_CONFIG.macro_zoom,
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
 * Deterministic smooth macro zoom multiplier over normalized slide progress `t` (0..1).
 * Returns `1` when `macroZoom <= 1`, otherwise eases smoothly from `1` into `macroZoom`.
 */
export function computeMacroZoomMultiplier(
  progress: number,
  macroZoom: number,
): number {
  if (!Number.isFinite(macroZoom) || macroZoom <= 1) {
    return 1;
  }
  const eased = smoothstep01(progress);
  return 1 + (macroZoom - 1) * eased;
}

/**
 * Deterministic commercial specular light sweep moving smoothly across the product
 * from left to right over `progress` (0..1) to glint across matte/metallic edges.
 */
export function computeStudioSpecularSweep(
  progress: number,
): SpecularSweepLightState {
  const t = clamp(progress, 0, 1);
  const x = -3.8 + t * 7.6;
  const y = 2.35 + Math.sin(t * Math.PI) * 0.45;
  const z = 3.6;
  const envelope = Math.sin(t * Math.PI);
  const intensity = envelope < 1e-6 ? 0 : Number((1.15 * envelope).toFixed(4));
  return {
    position: [Number(x.toFixed(4)), Number(y.toFixed(4)), z],
    intensity,
  };
}

/**
 * Computes weighted 3D center of mass from geometry samples so asymmetrical products
 * (e.g. a bulky cuff/buckle with a long thin strap tail) frame dead-center on their hero mass.
 */
export function computeWeightedCenter3D(
  samples: readonly WeightedPoint3D[],
  fallback: Vec3 = [0, 0, 0],
): Vec3 {
  let sumX = 0;
  let sumY = 0;
  let sumZ = 0;
  let totalWeight = 0;

  for (const s of samples) {
    if (!Number.isFinite(s.weight) || s.weight <= 0) continue;
    sumX += s.x * s.weight;
    sumY += s.y * s.weight;
    sumZ += s.z * s.weight;
    totalWeight += s.weight;
  }

  if (totalWeight <= 1e-8) {
    return fallback;
  }
  return [sumX / totalWeight, sumY / totalWeight, sumZ / totalWeight];
}

/**
 * Computes deterministic per-frame root transform, macro zoom, and explode distance for a `.glb` product model.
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

  const macroZoomScale = computeMacroZoomMultiplier(t, resolved.macro_zoom);
  const explodeOffset =
    resolved.explode_strength > 0
      ? computeExplodeFactor(t) * resolved.explode_strength
      : 0;

  return {
    position: [
      resolved.position[0] + resolved.focus_offset[0],
      resolved.position[1] + resolved.focus_offset[1] + floatY,
      resolved.position[2] + resolved.focus_offset[2],
    ],
    rotationRad: [rx, ry, rz],
    scale: resolved.scale * macroZoomScale,
    macroZoomScale,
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
