import type {
  Biomechanics2DConfig,
  BiomechanicsCable,
  BiomechanicsKeyframe,
  BiomechanicsMuscle,
  BiomechanicsTelemetry,
  BiomechanicsView,
} from "../schema/projectSchema";

export const BIO_SVG_WIDTH = 866;
export const BIO_SVG_HEIGHT = 820;
export const BIO_DEFAULT_HIGHLIGHT_COLOR = "#E63946";

export type Point2D = {
  readonly x: number;
  readonly y: number;
};

export type InterpolatedBiomechanicsAngles = {
  readonly shoulderDeg: number;
  readonly elbowDeg: number;
  /** Normalized 0..1 contraction intensity (peaks near peak rep / mid-cycle) */
  readonly contractionIntensity: number;
};

export type BiomechanicsPose2D = {
  readonly view: BiomechanicsView;
  readonly shoulder: Point2D;
  readonly elbow: Point2D;
  readonly wrist: Point2D;
  readonly cuffRing: Point2D;
  readonly handTip: Point2D;
  readonly upperArmAngleRad: number;
  readonly forearmAngleRad: number;
  readonly upperArmPath: string;
  readonly forearmPath: string;
  readonly handPath: string;
  readonly musclePath: string;
  readonly muscleStriationPaths: readonly string[];
  readonly muscleCenter: Point2D;
};

export type DanglingStrap2DResult = {
  readonly anchor: Point2D;
  readonly tip: Point2D;
  readonly control: Point2D;
  readonly angleRad: number;
  readonly ribbonPath: string;
  readonly centerLinePath: string;
};

export type ResolvedTelemetryBadge = {
  readonly kind: "wrist" | "advantage" | "info";
  readonly label: string;
};

const DEG2RAD = Math.PI / 180;

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function smoothstep01(t: number): number {
  const c = clamp(t, 0, 1);
  return 0.5 - 0.5 * Math.cos(c * Math.PI);
}

function fmt(n: number): string {
  return n.toFixed(1);
}

function pt(p: Point2D): string {
  return `${fmt(p.x)} ${fmt(p.y)}`;
}

function offsetPt(
  origin: Point2D,
  ux: number,
  uy: number,
  nx: number,
  ny: number,
  along: number,
  perp: number,
): Point2D {
  return {
    x: origin.x + ux * along + nx * perp,
    y: origin.y + uy * along + ny * perp,
  };
}

/**
 * Default biomechanical keyframes when a slide omits explicit keyframes.
 */
export function getDefaultBiomechanicsKeyframes(
  view: BiomechanicsView,
): readonly BiomechanicsKeyframe[] {
  if (view === "front_3_4") {
    // Cable lateral raise abduction cycle
    return [
      { t: 0, shoulder_deg: 14, elbow_deg: 16, loop: true },
      { t: 0.5, shoulder_deg: 82, elbow_deg: 14, loop: true },
      { t: 1, shoulder_deg: 14, elbow_deg: 16, loop: true },
    ];
  }
  // Side-profile cable tricep pushdown extension cycle
  return [
    { t: 0, shoulder_deg: 10, elbow_deg: 98, loop: true },
    { t: 0.5, shoulder_deg: 6, elbow_deg: 10, loop: true },
    { t: 1, shoulder_deg: 10, elbow_deg: 98, loop: true },
  ];
}

/**
 * Smoothly interpolates `biomechanics_config.keyframes` at normalized slide progress `t` (0..1).
 * Supports `loop: true` cyclic wrapping back to the starting pose.
 */
export function interpolateBiomechanicsKeyframes(
  keyframes: readonly BiomechanicsKeyframe[] | undefined,
  progress: number,
  view: BiomechanicsView = "side_arm",
): InterpolatedBiomechanicsAngles {
  const source =
    keyframes && keyframes.length > 0
      ? keyframes
      : getDefaultBiomechanicsKeyframes(view);

  const sorted = [...source].sort((a, b) => a.t - b.t);
  const t = clamp(progress, 0, 1);

  if (sorted.length === 1) {
    return {
      shoulderDeg: sorted[0].shoulder_deg,
      elbowDeg: sorted[0].elbow_deg,
      contractionIntensity: 0.7,
    };
  }

  const shouldLoop = sorted.some((k) => k.loop === true);
  const effective: BiomechanicsKeyframe[] = [...sorted];

  if (shouldLoop && effective[effective.length - 1].t < 0.999) {
    effective.push({
      t: 1,
      shoulder_deg: effective[0].shoulder_deg,
      elbow_deg: effective[0].elbow_deg,
      loop: true,
    });
  }

  let k0 = effective[0];
  let k1 = effective[effective.length - 1];

  if (t <= effective[0].t) {
    k0 = effective[0];
    k1 = effective[0];
  } else if (t >= effective[effective.length - 1].t) {
    k0 = effective[effective.length - 1];
    k1 = effective[effective.length - 1];
  } else {
    for (let i = 0; i < effective.length - 1; i += 1) {
      if (t >= effective[i].t && t <= effective[i + 1].t) {
        k0 = effective[i];
        k1 = effective[i + 1];
        break;
      }
    }
  }

  const span = k1.t - k0.t;
  const localAlpha = span <= 1e-6 ? 0 : smoothstep01((t - k0.t) / span);
  const shoulderDeg = k0.shoulder_deg + (k1.shoulder_deg - k0.shoulder_deg) * localAlpha;
  const elbowDeg = k0.elbow_deg + (k1.elbow_deg - k0.elbow_deg) * localAlpha;

  // Compute contraction intensity cleanly from range-of-motion excursion
  let contractionIntensity: number;
  if (view === "front_3_4") {
    const minS = Math.min(...effective.map((k) => k.shoulder_deg));
    const maxS = Math.max(...effective.map((k) => k.shoulder_deg));
    const spanS = Math.max(1, maxS - minS);
    contractionIntensity = clamp((shoulderDeg - minS) / spanS, 0, 1);
  } else {
    // For side_arm (e.g. tricep pushdown), smaller elbow_deg = peak extension contraction
    const minE = Math.min(...effective.map((k) => k.elbow_deg));
    const maxE = Math.max(...effective.map((k) => k.elbow_deg));
    const spanE = Math.max(1, maxE - minE);
    contractionIntensity = clamp((maxE - elbowDeg) / spanE, 0, 1);
  }

  return { shoulderDeg, elbowDeg, contractionIntensity };
}

/**
 * Builds sleek anatomical 2D SVG limb contours, relaxed open hand geometry,
 * and pulsing target muscle belly paths strictly inside the 866x820 SVG stage.
 */
export function computeBiomechanics2DPose(
  view: BiomechanicsView,
  shoulderDeg: number,
  elbowDeg: number,
  highlightMuscle: BiomechanicsMuscle = view === "front_3_4"
    ? "lateral_delt"
    : "tricep",
): BiomechanicsPose2D {
  const isFront = view === "front_3_4";
  const shoulder: Point2D = isFront ? { x: 382, y: 268 } : { x: 282, y: 278 };
  const upperLen = isFront ? 176 : 206;
  const forearmLen = isFront ? 160 : 184;
  const handLen = isFront ? 60 : 70;

  // 0 deg = straight down (+Y = +90 deg in SVG coords).
  // Positive shoulder_deg swings arm forward/outward (+X, counter-clockwise in SVG).
  const upperArmAngleRad = (90 - shoulderDeg) * DEG2RAD;
  const forearmAngleRad = (90 - shoulderDeg - elbowDeg) * DEG2RAD;

  const u1x = Math.cos(upperArmAngleRad);
  const u1y = Math.sin(upperArmAngleRad);
  // Anterior/outer normal (+n1 points toward front/upward for side_arm & upward/outward for front_3_4)
  const n1x = u1y;
  const n1y = -u1x;

  const elbow: Point2D = {
    x: shoulder.x + u1x * upperLen,
    y: shoulder.y + u1y * upperLen,
  };

  const u2x = Math.cos(forearmAngleRad);
  const u2y = Math.sin(forearmAngleRad);
  const n2x = u2y;
  const n2y = -u2x;

  const wrist: Point2D = {
    x: elbow.x + u2x * forearmLen,
    y: elbow.y + u2y * forearmLen,
  };

  // Wrist cuff sits slightly proximal to the wrist crease with its metallic D-ring on the radial/anterior side
  const cuffCenter = offsetPt(elbow, u2x, u2y, n2x, n2y, forearmLen - 16, 0);
  const cuffRing = offsetPt(cuffCenter, u2x, u2y, n2x, n2y, 0, isFront ? -20 : 20);

  const handTip: Point2D = {
    x: wrist.x + u2x * handLen,
    y: wrist.y + u2y * handLen,
  };

  // 1. Sleek anatomical upper arm contour (deltoid cap -> bicep front / tricep back -> elbow taper)
  const uaTop = offsetPt(shoulder, u1x, u1y, n1x, n1y, -26, 0);
  const uaAnt1 = offsetPt(shoulder, u1x, u1y, n1x, n1y, 16, 36);
  const uaAnt2 = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.56, 33);
  const uaAntEnd = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen + 4, 20);
  const uaElbowTip = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen + 14, -2);
  const uaPostEnd = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen - 4, -23);
  const uaPost2 = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.48, -38);
  const uaPost1 = offsetPt(shoulder, u1x, u1y, n1x, n1y, 10, -35);

  const upperArmPath = [
    `M ${pt(uaTop)}`,
    `C ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, -22, 32))}, ${pt(uaAnt1)}, ${pt(uaAnt2)}`,
    `C ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.82, 26))}, ${pt(uaAntEnd)}, ${pt(uaElbowTip)}`,
    `C ${pt(uaPostEnd)}, ${pt(uaPost2)}, ${pt(uaPost1)}`,
    `C ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, -20, -30))}, ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, -28, -14))}, ${pt(uaTop)}`,
    "Z",
  ].join(" ");

  // 2. Tapered anatomical forearm contour (brachioradialis flare -> slim wrist)
  const faStartAnt = offsetPt(elbow, u2x, u2y, n2x, n2y, -8, 22);
  const faFlareAnt = offsetPt(elbow, u2x, u2y, n2x, n2y, forearmLen * 0.3, 27);
  const faWristAnt = offsetPt(elbow, u2x, u2y, n2x, n2y, forearmLen + 2, 12);
  const faWristPost = offsetPt(elbow, u2x, u2y, n2x, n2y, forearmLen + 2, -12);
  const faFlarePost = offsetPt(elbow, u2x, u2y, n2x, n2y, forearmLen * 0.34, -22);
  const faStartPost = offsetPt(elbow, u2x, u2y, n2x, n2y, -10, -20);

  const forearmPath = [
    `M ${pt(faStartAnt)}`,
    `C ${pt(faFlareAnt)}, ${pt(offsetPt(elbow, u2x, u2y, n2x, n2y, forearmLen * 0.72, 17))}, ${pt(faWristAnt)}`,
    `L ${pt(faWristPost)}`,
    `C ${pt(offsetPt(elbow, u2x, u2y, n2x, n2y, forearmLen * 0.7, -15))}, ${pt(faFlarePost)}, ${pt(faStartPost)}`,
    `Q ${pt(offsetPt(elbow, u2x, u2y, n2x, n2y, -18, 0))}, ${pt(faStartAnt)}`,
    "Z",
  ].join(" ");

  // 3. Relaxed open hand silhouette (natural un-gripped palm + subtle parted thumb & relaxed fingers)
  const hBaseAnt = offsetPt(wrist, u2x, u2y, n2x, n2y, 0, 11);
  const hThumbMid = offsetPt(wrist, u2x, u2y, n2x, n2y, handLen * 0.34, 24);
  const hThumbTip = offsetPt(wrist, u2x, u2y, n2x, n2y, handLen * 0.56, 20);
  const hWeb = offsetPt(wrist, u2x, u2y, n2x, n2y, handLen * 0.44, 10);
  const hIndexTip = offsetPt(wrist, u2x, u2y, n2x, n2y, handLen * 0.98, 10);
  const hMidTip = offsetPt(wrist, u2x, u2y, n2x, n2y, handLen * 1.04, 1);
  const hPinkyTip = offsetPt(wrist, u2x, u2y, n2x, n2y, handLen * 0.84, -12);
  const hBasePost = offsetPt(wrist, u2x, u2y, n2x, n2y, 0, -11);

  const handPath = [
    `M ${pt(hBaseAnt)}`,
    `Q ${pt(hThumbMid)}, ${pt(hThumbTip)}`,
    `Q ${pt(offsetPt(wrist, u2x, u2y, n2x, n2y, handLen * 0.52, 12))}, ${pt(hWeb)}`,
    `Q ${pt(offsetPt(wrist, u2x, u2y, n2x, n2y, handLen * 0.78, 12))}, ${pt(hIndexTip)}`,
    `Q ${pt(hMidTip)}, ${pt(hPinkyTip)}`,
    `Q ${pt(offsetPt(wrist, u2x, u2y, n2x, n2y, handLen * 0.42, -16))}, ${pt(hBasePost)}`,
    "Z",
  ].join(" ");

  // 4. Anatomical target muscle belly + fiber striation curves
  let musclePath: string;
  let muscleStriationPaths: string[];
  let muscleCenter: Point2D;

  if (highlightMuscle === "tricep") {
    const mStart = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.14, -10);
    const mOut1 = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.34, -37);
    const mOut2 = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.68, -32);
    const mEnd = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.86, -12);
    const mIn2 = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.62, -6);
    const mIn1 = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.34, -4);
    musclePath = [
      `M ${pt(mStart)}`,
      `C ${pt(mOut1)}, ${pt(mOut2)}, ${pt(mEnd)}`,
      `C ${pt(mIn2)}, ${pt(mIn1)}, ${pt(mStart)}`,
      "Z",
    ].join(" ");
    muscleCenter = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.48, -21);
    muscleStriationPaths = [
      `M ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.24, -14))} Q ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.5, -24))}, ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.78, -15))}`,
      `M ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.28, -21))} Q ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.52, -31))}, ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.74, -20))}`,
    ];
  } else if (highlightMuscle === "bicep") {
    const mStart = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.18, 8);
    const mOut1 = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.4, 34);
    const mOut2 = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.68, 30);
    const mEnd = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.85, 10);
    const mIn = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.52, 5);
    musclePath = [
      `M ${pt(mStart)}`,
      `C ${pt(mOut1)}, ${pt(mOut2)}, ${pt(mEnd)}`,
      `Q ${pt(mIn)}, ${pt(mStart)}`,
      "Z",
    ].join(" ");
    muscleCenter = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.52, 19);
    muscleStriationPaths = [
      `M ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.26, 14))} Q ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.52, 24))}, ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.78, 13))}`,
    ];
  } else if (highlightMuscle === "lateral_delt") {
    const dCap = offsetPt(shoulder, u1x, u1y, n1x, n1y, -26, 10);
    const dOuter = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.16, 40);
    const dTip = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.44, 14);
    const dInner = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.12, -20);
    musclePath = [
      `M ${pt(dCap)}`,
      `C ${pt(dOuter)}, ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.34, 32))}, ${pt(dTip)}`,
      `C ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.26, -8))}, ${pt(dInner)}, ${pt(dCap)}`,
      "Z",
    ].join(" ");
    muscleCenter = offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.12, 16);
    muscleStriationPaths = [
      `M ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, -16, 8))} Q ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.12, 24))}, ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.38, 13))}`,
      `M ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, -14, -4))} Q ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.12, 12))}, ${pt(offsetPt(shoulder, u1x, u1y, n1x, n1y, upperLen * 0.38, 10))}`,
    ];
  } else if (highlightMuscle === "forearm") {
    const fStart = offsetPt(elbow, u2x, u2y, n2x, n2y, forearmLen * 0.06, 6);
    const fOut1 = offsetPt(elbow, u2x, u2y, n2x, n2y, forearmLen * 0.28, 25);
    const fOut2 = offsetPt(elbow, u2x, u2y, n2x, n2y, forearmLen * 0.62, 16);
    const fEnd = offsetPt(elbow, u2x, u2y, n2x, n2y, forearmLen * 0.78, 3);
    const fIn = offsetPt(elbow, u2x, u2y, n2x, n2y, forearmLen * 0.38, -8);
    musclePath = [
      `M ${pt(fStart)}`,
      `C ${pt(fOut1)}, ${pt(fOut2)}, ${pt(fEnd)}`,
      `Q ${pt(fIn)}, ${pt(fStart)}`,
      "Z",
    ].join(" ");
    muscleCenter = offsetPt(elbow, u2x, u2y, n2x, n2y, forearmLen * 0.38, 10);
    muscleStriationPaths = [
      `M ${pt(offsetPt(elbow, u2x, u2y, n2x, n2y, forearmLen * 0.14, 12))} Q ${pt(offsetPt(elbow, u2x, u2y, n2x, n2y, forearmLen * 0.4, 16))}, ${pt(offsetPt(elbow, u2x, u2y, n2x, n2y, forearmLen * 0.7, 7))}`,
    ];
  } else {
    // core (anatomical oblique & rectus belly on torso)
    if (isFront) {
      musclePath =
        "M 262 428 C 296 416, 336 416, 368 428 C 362 508, 356 588, 344 654 C 322 666, 304 666, 282 654 C 270 588, 266 508, 262 428 Z";
      muscleCenter = { x: 315, y: 540 };
      muscleStriationPaths = [
        "M 315 432 L 315 650",
        "M 276 488 Q 315 496, 354 488",
        "M 280 554 Q 315 562, 350 554",
      ];
    } else {
      musclePath =
        "M 254 438 C 304 434, 332 456, 336 520 C 338 584, 326 642, 302 668 C 274 666, 252 634, 248 564 C 246 504, 248 462, 254 438 Z";
      muscleCenter = { x: 294, y: 552 };
      muscleStriationPaths = [
        "M 264 494 Q 296 502, 328 496",
        "M 262 558 Q 296 566, 326 560",
      ];
    }
  }

  return {
    view,
    shoulder,
    elbow,
    wrist,
    cuffRing,
    handTip,
    upperArmAngleRad,
    forearmAngleRad,
    upperArmPath,
    forearmPath,
    handPath,
    musclePath,
    muscleStriationPaths,
    muscleCenter,
  };
}

/**
 * Resolves the cable pulley coordinates in the 866x820 SVG stage.
 * Supports either normalized [0..1, 0..1] or stage pixel coordinates,
 * and clamps safely inside the visible stage bounds.
 */
export function resolveCablePulleyPoint(
  cable: BiomechanicsCable | undefined,
  view: BiomechanicsView,
): Point2D {
  if (!cable) {
    return view === "front_3_4" ? { x: 520, y: 748 } : { x: 706, y: 88 };
  }
  const [rawX, rawY] = cable.pulley;
  const isNormalized =
    rawX >= 0 && rawX <= 1 && rawY >= 0 && rawY <= 1;
  const x = isNormalized ? 40 + rawX * (BIO_SVG_WIDTH - 80) : rawX;
  const y = isNormalized ? 40 + rawY * (BIO_SVG_HEIGHT - 80) : rawY;
  return {
    x: clamp(x, 36, BIO_SVG_WIDTH - 36),
    y: clamp(y, 36, BIO_SVG_HEIGHT - 36),
  };
}

/**
 * Deterministic frame-based damped pendulum simulation for the 2D SVG `dangling_strap`.
 * Produces a smooth quadratic-bezier tapering ribbon anchored at the wrist cuff
 * that sways naturally in response to wrist acceleration with zero jitter at 60fps.
 */
export function simulateDanglingStrap2D(
  currentFrame: number,
  fps: number,
  sampleAnchor: (frame: number) => Point2D,
  options?: {
    readonly length?: number;
    readonly damping?: number;
    readonly gravity?: number;
  },
): DanglingStrap2DResult {
  const length = clamp(options?.length ?? 112, 32, 260);
  const damping = clamp(options?.damping ?? 3.4, 0.5, 12);
  const gravity = clamp(options?.gravity ?? 1280, 200, 4000);
  const safeFps = Math.max(15, fps);
  const dt = 1 / safeFps;
  const steps = Math.max(0, Math.min(Math.round(currentFrame), 900));

  let theta = 0.06; // subtle initial rest lean
  let omega = 0;

  let prev2 = sampleAnchor(0);
  let prev1 = sampleAnchor(0);

  for (let f = 1; f <= steps; f += 1) {
    const curr = sampleAnchor(f);
    // Wrist linear acceleration in px/s^2
    const ax = clamp((curr.x - 2 * prev1.x + prev2.x) / (dt * dt), -9000, 9000);
    const ay = clamp((curr.y - 2 * prev1.y + prev2.y) / (dt * dt), -9000, 9000);

    // Pendulum torque from gravity + wrist acceleration
    const alpha =
      -(gravity / length) * Math.sin(theta) -
      (ax / length) * Math.cos(theta) -
      (ay / length) * Math.sin(theta) -
      damping * omega;

    omega += alpha * dt;
    theta = clamp(theta + omega * dt, -1.05, 1.05);

    prev2 = prev1;
    prev1 = curr;
  }

  const anchor = sampleAnchor(Math.max(0, Math.round(currentFrame)));
  const dx = Math.sin(theta);
  const dy = Math.cos(theta);

  // Subtle velocity-induced curve at the midpoint for organic fabric whip
  const bendOffset = clamp(-omega * 9.5, -26, 26);
  const perpX = dy;
  const perpY = -dx;

  const tip: Point2D = {
    x: anchor.x + dx * length,
    y: anchor.y + dy * length,
  };
  const control: Point2D = {
    x: anchor.x + dx * (length * 0.52) + perpX * bendOffset,
    y: anchor.y + dy * (length * 0.52) + perpY * bendOffset,
  };

  // Build tapering ribbon polygon around the quadratic bezier spine
  const topHalfW = 7.5;
  const midHalfW = 6.2;
  const tipHalfW = 4.6;

  const aL: Point2D = { x: anchor.x - perpX * topHalfW, y: anchor.y - perpY * topHalfW };
  const aR: Point2D = { x: anchor.x + perpX * topHalfW, y: anchor.y + perpY * topHalfW };
  const cL: Point2D = { x: control.x - perpX * midHalfW, y: control.y - perpY * midHalfW };
  const cR: Point2D = { x: control.x + perpX * midHalfW, y: control.y + perpY * midHalfW };
  const tL: Point2D = { x: tip.x - perpX * tipHalfW, y: tip.y - perpY * tipHalfW };
  const tR: Point2D = { x: tip.x + perpX * tipHalfW, y: tip.y + perpY * tipHalfW };

  const ribbonPath = [
    `M ${pt(aL)}`,
    `Q ${pt(cL)}, ${pt(tL)}`,
    `L ${pt(tR)}`,
    `Q ${pt(cR)}, ${pt(aR)}`,
    "Z",
  ].join(" ");

  const centerLinePath = `M ${pt(anchor)} Q ${pt(control)}, ${pt(tip)}`;

  return {
    anchor,
    tip,
    control,
    angleRad: theta,
    ribbonPath,
    centerLinePath,
  };
}

/**
 * Normalizes `biomechanics_config.telemetry` (whether array or `{ wrist_badge, advantage_badge }` object)
 * into up to 2 crisp telemetry callout badges.
 */
export function resolveBiomechanicsTelemetry(
  telemetry: BiomechanicsTelemetry | undefined,
): readonly ResolvedTelemetryBadge[] {
  if (!telemetry) return [];
  const out: ResolvedTelemetryBadge[] = [];

  const pushBadge = (kind: "wrist" | "advantage" | "info", raw?: string) => {
    const trimmed = raw?.trim();
    if (!trimmed || out.length >= 2) return;
    out.push({ kind, label: trimmed });
  };

  if (Array.isArray(telemetry)) {
    for (const entry of telemetry) {
      if (out.length >= 2) break;
      if (typeof entry === "string") {
        const upper = entry.toUpperCase();
        const kind = upper.includes("WRIST")
          ? "wrist"
          : upper.includes("MOTOR") || upper.includes("↑") || upper.includes("RECRUIT")
            ? "advantage"
            : "info";
        pushBadge(kind, entry);
      } else if ("label" in entry) {
        pushBadge(entry.kind ?? "info", entry.label);
      } else {
        pushBadge("wrist", entry.wrist_badge);
        pushBadge("advantage", entry.advantage_badge);
      }
    }
  } else {
    pushBadge("wrist", telemetry.wrist_badge);
    pushBadge("advantage", telemetry.advantage_badge);
  }

  return out;
}

/**
 * Resolves a complete `Biomechanics2DConfig` with safe defaults.
 */
export function resolveBiomechanics2DConfig(
  cfg: Biomechanics2DConfig | undefined,
): Required<Pick<Biomechanics2DConfig, "view" | "highlight_muscle">> &
  Omit<Biomechanics2DConfig, "view" | "highlight_muscle"> {
  return {
    view: cfg?.view ?? "side_arm",
    highlight_muscle:
      cfg?.highlight_muscle ??
      (cfg?.view === "front_3_4" ? "lateral_delt" : "tricep"),
    keyframes: cfg?.keyframes ?? [],
    highlight_color: cfg?.highlight_color,
    cable: cfg?.cable,
    dangling_strap: cfg?.dangling_strap,
    telemetry: cfg?.telemetry,
  };
}
