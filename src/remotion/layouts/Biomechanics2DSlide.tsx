import type React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import {
  BIO_DEFAULT_HIGHLIGHT_COLOR,
  BIO_SVG_HEIGHT,
  BIO_SVG_WIDTH,
  computeBiomechanics2DPose,
  interpolateBiomechanicsKeyframes,
  resolveBiomechanics2DConfig,
  resolveBiomechanicsTelemetry,
  resolveCablePulleyPoint,
  simulateDanglingStrap2D,
} from "../../2d/biomechanicsMath";
import { getMotionPresetProfile } from "../../presets/motionPresets";
import { TIKTOK_SAFE_BOUNDS } from "../../presets/safeZones";
import type {
  MotionPreset,
  SlideConfig,
  VariantCopy,
} from "../../schema/projectSchema";
import { colorWithOpacity, type ResolvedTheme } from "../../themes/themes";

export type Biomechanics2DSlideProps = {
  readonly slide: SlideConfig;
  readonly copy: VariantCopy;
  readonly theme: ResolvedTheme;
  readonly motionPreset: MotionPreset;
  readonly isFirstSlide: boolean;
  readonly slideDurationInFrames: number;
};

const SideArmTorsoSvg: React.FC = () => (
  <g>
    {/* Minimalist side-profile head & neck silhouette */}
    <path
      d="M 274 72 C 306 72, 326 96, 324 128 C 323 142, 329 149, 325 156 C 321 162, 322 174, 314 184 C 304 195, 294 196, 291 206 L 293 234 C 276 238, 256 236, 244 226 L 246 196 C 234 180, 228 158, 230 132 C 232 94, 248 72, 274 72 Z"
      fill="url(#bioBodyFill)"
      stroke="#94A3B8"
      strokeWidth={2.2}
      strokeLinejoin="round"
    />
    {/* Sculpted side-profile torso (upper back -> tapered lumbar & athletic chest) */}
    <path
      d="M 244 224 C 216 240, 194 274, 188 326 C 182 384, 194 456, 214 532 C 228 588, 228 656, 216 738 L 328 738 C 340 676, 344 610, 336 534 C 330 478, 342 420, 348 370 C 354 316, 342 266, 304 234 Z"
      fill="url(#bioBodyFill)"
      stroke="#94A3B8"
      strokeWidth={2.2}
      strokeLinejoin="round"
    />
    {/* Subtle anatomical contour lines (spine, scapula & ribcage profile) */}
    <path
      d="M 218 258 C 206 320, 212 406, 236 508 C 248 564, 250 634, 242 712"
      fill="none"
      stroke="rgba(148, 163, 184, 0.24)"
      strokeWidth={1.6}
      strokeDasharray="6 6"
    />
    <path
      d="M 332 336 C 322 368, 314 398, 316 440"
      fill="none"
      stroke="rgba(148, 163, 184, 0.22)"
      strokeWidth={1.6}
    />
    <path
      d="M 232 292 C 254 272, 294 270, 326 286"
      fill="none"
      stroke="rgba(148, 163, 184, 0.22)"
      strokeWidth={1.5}
    />
  </g>
);

const FrontThreeQuarterTorsoSvg: React.FC = () => (
  <g>
    {/* Minimalist 3/4 front head & neck */}
    <path
      d="M 304 66 C 334 66, 352 90, 350 128 C 348 158, 332 184, 306 188 C 278 184, 262 158, 260 128 C 258 90, 274 66, 304 66 Z"
      fill="url(#bioBodyFill)"
      stroke="#94A3B8"
      strokeWidth={2.2}
      strokeLinejoin="round"
    />
    <path
      d="M 284 182 L 280 222 C 296 232, 316 232, 332 222 L 328 182"
      fill="url(#bioBodyFill)"
      stroke="#94A3B8"
      strokeWidth={2.0}
    />
    {/* Relaxed non-working left arm at side */}
    <path
      d="M 218 258 C 192 276, 174 320, 166 392 C 160 454, 152 526, 148 594 C 146 618, 152 634, 162 638 C 174 636, 182 614, 186 588 C 194 528, 206 468, 218 410 Z"
      fill="url(#bioBodyFill)"
      stroke="rgba(148, 163, 184, 0.65)"
      strokeWidth={2}
      strokeLinejoin="round"
    />
    {/* Sculpted 3/4 athletic upper torso */}
    <path
      d="M 280 222 C 252 232, 224 242, 208 266 C 198 308, 206 376, 226 446 C 242 504, 248 576, 240 734 L 386 734 C 378 584, 384 504, 396 440 C 408 378, 412 316, 404 268 C 388 242, 358 232, 332 222 Z"
      fill="url(#bioBodyFill)"
      stroke="#94A3B8"
      strokeWidth={2.2}
      strokeLinejoin="round"
    />
    {/* Minimalist collarbone, sternum, and pectoral linework */}
    <path
      d="M 232 256 Q 268 246, 306 258 Q 344 246, 380 256"
      fill="none"
      stroke="rgba(203, 213, 225, 0.34)"
      strokeWidth={1.8}
    />
    <path
      d="M 308 258 L 310 412"
      fill="none"
      stroke="rgba(148, 163, 184, 0.2)"
      strokeWidth={1.4}
      strokeDasharray="5 5"
    />
    <path
      d="M 234 342 Q 272 362, 306 346 Q 342 362, 380 340"
      fill="none"
      stroke="rgba(148, 163, 184, 0.26)"
      strokeWidth={1.6}
    />
  </g>
);

/**
 * `biomechanics_2d` layout:
 * Sleek minimalist dark-mode 2D SVG anatomical wireframe silhouette rendered at
 * razor-sharp 60fps strictly inside TikTok Shop safe bounds (`866x1240`).
 */
export const Biomechanics2DSlide: React.FC<Biomechanics2DSlideProps> = ({
  slide,
  copy,
  theme,
  motionPreset,
  isFirstSlide,
  slideDurationInFrames,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const profile = getMotionPresetProfile(motionPreset);
  const cfg = resolveBiomechanics2DConfig(slide.biomechanics_config);

  const progress = interpolate(
    frame,
    [0, Math.max(1, slideDurationInFrames - 1)],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  const angles = interpolateBiomechanicsKeyframes(
    cfg.keyframes,
    progress,
    cfg.view,
  );
  const pose = computeBiomechanics2DPose(
    cfg.view,
    angles.shoulderDeg,
    angles.elbowDeg,
    cfg.highlight_muscle,
  );

  const highlightColor =
    cfg.highlight_color ??
    (theme.accent_color.toLowerCase() === "#e63946"
      ? theme.accent_color
      : BIO_DEFAULT_HIGHLIGHT_COLOR);

  const pulseWave = 0.5 + 0.5 * Math.sin((frame / Math.max(1, fps)) * Math.PI * 3.2);
  const muscleGlowOpacity =
    0.34 + angles.contractionIntensity * 0.46 + pulseWave * 0.14;

  // Resolve optional cable pulley & attachment point
  const hasCable = Boolean(cfg.cable);
  const pulleyPt = hasCable
    ? resolveCablePulleyPoint(cfg.cable, cfg.view)
    : null;
  const cableTargetPt =
    cfg.cable?.attach === "hand" ? pose.handTip : pose.cuffRing;

  // Resolve deterministic damped pendulum dangling strap
  const strapEnabled = Boolean(cfg.dangling_strap?.enabled);
  const strap = strapEnabled
    ? simulateDanglingStrap2D(
        frame,
        fps,
        (f) => {
          const p = interpolate(
            f,
            [0, Math.max(1, slideDurationInFrames - 1)],
            [0, 1],
            { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
          );
          const a = interpolateBiomechanicsKeyframes(cfg.keyframes, p, cfg.view);
          const samplePose = computeBiomechanics2DPose(
            cfg.view,
            a.shoulderDeg,
            a.elbowDeg,
            cfg.highlight_muscle,
          );
          return samplePose.cuffRing;
        },
        { length: cfg.dangling_strap?.length },
      )
    : null;

  const telemetryBadges = resolveBiomechanicsTelemetry(cfg.telemetry);
  const hasWristTelemetry = telemetryBadges.some((b) => b.kind === "wrist");

  // Header & badge copy resolution
  const badgeText = copy.badge?.trim() || slide.badge?.trim() || "";
  const headlineText =
    copy.headline?.trim() || copy.h1?.trim() || slide.h1?.trim() || "";
  const subText =
    copy.subheadline?.trim() || copy.sub?.trim() || slide.sub?.trim() || "";
  const hasHeader = Boolean(badgeText || headlineText || subText);

  const headerProgress = isFirstSlide
    ? 1
    : spring({
        frame,
        fps,
        config: {
          damping: profile.springDamping,
          stiffness: profile.springStiffness,
        },
      });
  const telemetryProgress = isFirstSlide
    ? 1
    : spring({
        frame: Math.max(0, frame - 8),
        fps,
        config: {
          damping: profile.springDamping,
          stiffness: profile.springStiffness,
        },
      });

  const cardBg = colorWithOpacity(theme.surface_color, theme.card_opacity);
  const cuffAngleDeg = (pose.forearmAngleRad * 180) / Math.PI;
  const cuffCenterX =
    pose.elbow.x + (pose.wrist.x - pose.elbow.x) * 0.91;
  const cuffCenterY =
    pose.elbow.y + (pose.wrist.y - pose.elbow.y) * 0.91;

  // Directional tension chevron along the cable vector
  let chevronPath = "";
  if (pulleyPt) {
    const vx = pulleyPt.x - cableTargetPt.x;
    const vy = pulleyPt.y - cableTargetPt.y;
    const dist = Math.max(1, Math.hypot(vx, vy));
    const ux = vx / dist;
    const uy = vy / dist;
    const px = -uy;
    const py = ux;
    const midX = cableTargetPt.x + ux * (dist * 0.52);
    const midY = cableTargetPt.y + uy * (dist * 0.52);
    const p1x = midX - ux * 11 + px * 8;
    const p1y = midY - uy * 11 + py * 8;
    const p2x = midX - ux * 11 - px * 8;
    const p2y = midY - uy * 11 - py * 8;
    chevronPath = `M ${p1x.toFixed(1)} ${p1y.toFixed(1)} L ${midX.toFixed(1)} ${midY.toFixed(1)} L ${p2x.toFixed(1)} ${p2y.toFixed(1)}`;
  }

  return (
    <AbsoluteFill
      style={{
        backgroundColor: theme.bg_color,
        background: `radial-gradient(circle at 50% 42%, #151820 0%, ${theme.bg_color} 78%)`,
        overflow: "hidden",
      }}
    >
      {/* Optional Z-space watermark ONLY when depth_text is explicitly non-empty */}
      {copy.depth_text?.trim() ? (
        <AbsoluteFill
          style={{
            justifyContent: "center",
            alignItems: "center",
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              fontFamily: theme.font_display,
              fontSize: 184,
              fontWeight: 900,
              letterSpacing: "-0.04em",
              textTransform: "uppercase",
              color: theme.accent_color,
              opacity: slide.depth_config.depth_text_opacity * 0.65,
              whiteSpace: "nowrap",
            }}
          >
            {copy.depth_text}
          </div>
        </AbsoluteFill>
      ) : null}

      {/* Strict TikTok Safe-Zone Container (y: 220..1460, x: 44..910) */}
      <div
        style={{
          position: "absolute",
          left: TIKTOK_SAFE_BOUNDS.left,
          top: TIKTOK_SAFE_BOUNDS.top + 12,
          width: TIKTOK_SAFE_BOUNDS.width,
          height: TIKTOK_SAFE_BOUNDS.height - 24,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 16,
        }}
      >
        {/* Top Header Card */}
        {hasHeader ? (
          <div
            style={{
              backgroundColor: cardBg,
              border: `${theme.line_width}px solid ${theme.surface_border}`,
              borderRadius: theme.card_radius,
              padding: "20px 26px",
              backdropFilter: "blur(14px)",
              opacity: headerProgress,
              transform: `translate3d(0px, ${interpolate(headerProgress, [0, 1], [18, 0]).toFixed(2)}px, 0px)`,
            }}
          >
            {badgeText ? (
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 8,
                  fontFamily: theme.font_mono,
                  fontSize: 18,
                  fontWeight: 700,
                  letterSpacing: "0.09em",
                  textTransform: "uppercase",
                  color: highlightColor,
                  marginBottom: 6,
                }}
              >
                <span
                  style={{
                    width: 8,
                    height: 8,
                    borderRadius: 999,
                    backgroundColor: highlightColor,
                    display: "inline-block",
                  }}
                />
                {badgeText}
              </div>
            ) : null}

            {headlineText ? (
              <div
                style={{
                  fontFamily: theme.font_display,
                  fontSize: 48,
                  fontWeight: 900,
                  lineHeight: 1.06,
                  letterSpacing: "-0.025em",
                  color: theme.text_primary,
                }}
              >
                {headlineText}
              </div>
            ) : null}

            {subText ? (
              <div
                style={{
                  marginTop: 8,
                  fontFamily: theme.font_body,
                  fontSize: 24,
                  fontWeight: 600,
                  lineHeight: 1.3,
                  color: theme.text_secondary,
                }}
              >
                {subText}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Sleek Dark-Mode 2D SVG Anatomical Biomechanics Stage */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            position: "relative",
            backgroundColor: "rgba(18, 19, 22, 0.84)",
            border: `${theme.line_width}px solid ${theme.surface_border}`,
            borderRadius: theme.card_radius,
            overflow: "hidden",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <svg
            viewBox={`0 0 ${BIO_SVG_WIDTH} ${BIO_SVG_HEIGHT}`}
            width="100%"
            height="100%"
            preserveAspectRatio="xMidYMid meet"
            style={{ display: "block" }}
          >
            <defs>
              <linearGradient id="bioBodyFill" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#1D2028" />
                <stop offset="100%" stopColor="#101216" />
              </linearGradient>
              <radialGradient id="bioMuscleGlow" cx="50%" cy="50%" r="55%">
                <stop offset="0%" stopColor={highlightColor} stopOpacity="0.92" />
                <stop offset="58%" stopColor={highlightColor} stopOpacity="0.45" />
                <stop offset="100%" stopColor={highlightColor} stopOpacity="0" />
              </radialGradient>
              <linearGradient id="bioCableSteel" x1="0%" y1="0%" x2="100%" y2="100%">
                <stop offset="0%" stopColor="#F8FAFC" />
                <stop offset="50%" stopColor="#94A3B8" />
                <stop offset="100%" stopColor="#E2E8F0" />
              </linearGradient>
              <filter id="bioGlowFilter" x="-35%" y="-35%" width="170%" height="170%">
                <feGaussianBlur stdDeviation="12" result="blur" />
                <feMerge>
                  <feMergeNode in="blur" />
                  <feMergeNode in="SourceGraphic" />
                </feMerge>
              </filter>
            </defs>

            {/* Minimalist corner framing ticks & subtle anatomical axis */}
            <g stroke="rgba(148, 163, 184, 0.22)" strokeWidth={1.5} fill="none">
              <path d="M 24 54 L 24 24 L 54 24" />
              <path d="M 812 24 L 842 24 L 842 54" />
              <path d="M 24 766 L 24 796 L 54 796" />
              <path d="M 812 796 L 842 796 L 842 766" />
              <line
                x1="44"
                y1="742"
                x2="822"
                y2="742"
                stroke="rgba(148, 163, 184, 0.14)"
                strokeDasharray="4 8"
              />
            </g>

            {/* Subtle biomechanical view tag inside stage corner */}
            <text
              x="44"
              y="52"
              fill="rgba(148, 163, 184, 0.55)"
              fontFamily={theme.font_mono}
              fontSize="16"
              fontWeight="700"
              letterSpacing="1.6"
            >
              {cfg.view === "front_3_4"
                ? "BIOMECHANICS // FRONT 3/4 ABDUCTION"
                : "BIOMECHANICS // SAGITTAL EXTENSION"}
            </text>

            {/* 1. Torso & Head Anatomical Silhouette */}
            {cfg.view === "front_3_4" ? (
              <FrontThreeQuarterTorsoSvg />
            ) : (
              <SideArmTorsoSvg />
            )}

            {/* 2. Pulsing Core Highlight (when highlight_muscle === "core") */}
            {cfg.highlight_muscle === "core" ? (
              <g filter="url(#bioGlowFilter)">
                <path
                  d={pose.musclePath}
                  fill={highlightColor}
                  fillOpacity={muscleGlowOpacity}
                  stroke={highlightColor}
                  strokeWidth={2.2}
                />
                {pose.muscleStriationPaths.map((d, idx) => (
                  <path
                    key={idx}
                    d={d}
                    fill="none"
                    stroke="rgba(255,255,255,0.48)"
                    strokeWidth={1.5}
                  />
                ))}
              </g>
            ) : null}

            {/* 3. Tensioned Cable Vector & Pulley Wheel */}
            {pulleyPt ? (
              <g>
                {/* Pulley bracket & grooved wheel */}
                <circle
                  cx={pulleyPt.x}
                  cy={pulleyPt.y}
                  r={22}
                  fill="#181B22"
                  stroke="#94A3B8"
                  strokeWidth={2.4}
                />
                <circle
                  cx={pulleyPt.x}
                  cy={pulleyPt.y}
                  r={12}
                  fill="none"
                  stroke="rgba(226, 232, 240, 0.45)"
                  strokeWidth={1.5}
                />
                <circle cx={pulleyPt.x} cy={pulleyPt.y} r={4.5} fill="#E2E8F0" />

                {/* Tensioned cable vector straight to wrist cuff D-ring */}
                <line
                  x1={pulleyPt.x}
                  y1={pulleyPt.y}
                  x2={cableTargetPt.x}
                  y2={cableTargetPt.y}
                  stroke="url(#bioCableSteel)"
                  strokeWidth={3.2}
                  strokeLinecap="round"
                />
                <line
                  x1={pulleyPt.x}
                  y1={pulleyPt.y}
                  x2={cableTargetPt.x}
                  y2={cableTargetPt.y}
                  stroke={highlightColor}
                  strokeOpacity={0.3 + angles.contractionIntensity * 0.45}
                  strokeWidth={6}
                  strokeLinecap="round"
                />
                {chevronPath ? (
                  <path
                    d={chevronPath}
                    fill="none"
                    stroke="#F8FAFC"
                    strokeWidth={2.2}
                    strokeLinecap="round"
                    strokeLinejoin="round"
                  />
                ) : null}
              </g>
            ) : null}

            {/* 4. Dangling Strap (deterministic damped pendulum quadratic-bezier ribbon) */}
            {strap ? (
              <g>
                <path
                  d={strap.ribbonPath}
                  fill="#1A1D24"
                  stroke="#CBD5E1"
                  strokeWidth={1.8}
                  strokeLinejoin="round"
                />
                <path
                  d={strap.centerLinePath}
                  fill="none"
                  stroke={highlightColor}
                  strokeOpacity={0.78}
                  strokeWidth={1.6}
                  strokeDasharray="6 5"
                  strokeLinecap="round"
                />
              </g>
            ) : null}

            {/* 5. Articulated Working Arm (Upper Arm, Forearm, Relaxed Open Hand) */}
            <g>
              <path
                d={pose.upperArmPath}
                fill="url(#bioBodyFill)"
                stroke="#CBD5E1"
                strokeWidth={2.4}
                strokeLinejoin="round"
              />
              <path
                d={pose.forearmPath}
                fill="url(#bioBodyFill)"
                stroke="#CBD5E1"
                strokeWidth={2.4}
                strokeLinejoin="round"
              />
              <path
                d={pose.handPath}
                fill="url(#bioBodyFill)"
                stroke="#94A3B8"
                strokeWidth={2.0}
                strokeLinejoin="round"
              />

              {/* Subtle skeletal axis guide lines */}
              <line
                x1={pose.shoulder.x}
                y1={pose.shoulder.y}
                x2={pose.elbow.x}
                y2={pose.elbow.y}
                stroke="rgba(148, 163, 184, 0.25)"
                strokeWidth={1.5}
                strokeDasharray="5 5"
              />
              <line
                x1={pose.elbow.x}
                y1={pose.elbow.y}
                x2={pose.wrist.x}
                y2={pose.wrist.y}
                stroke="rgba(148, 163, 184, 0.25)"
                strokeWidth={1.5}
                strokeDasharray="5 5"
              />
            </g>

            {/* 6. Pulsing Target Anatomical Muscle Belly Glow */}
            {cfg.highlight_muscle !== "core" ? (
              <g>
                <circle
                  cx={pose.muscleCenter.x}
                  cy={pose.muscleCenter.y}
                  r={54 + angles.contractionIntensity * 18}
                  fill="url(#bioMuscleGlow)"
                  opacity={0.35 + angles.contractionIntensity * 0.45}
                />
                <g filter="url(#bioGlowFilter)">
                  <path
                    d={pose.musclePath}
                    fill={highlightColor}
                    fillOpacity={muscleGlowOpacity}
                    stroke={highlightColor}
                    strokeWidth={2.2}
                    strokeLinejoin="round"
                  />
                  {pose.muscleStriationPaths.map((d, idx) => (
                    <path
                      key={idx}
                      d={d}
                      fill="none"
                      stroke="rgba(255, 255, 255, 0.56)"
                      strokeWidth={1.5}
                      strokeLinecap="round"
                    />
                  ))}
                </g>
              </g>
            ) : null}

            {/* 7. Wrist Cuff Band & Metallic D-Ring Anchor */}
            <g
              transform={`translate(${cuffCenterX.toFixed(1)}, ${cuffCenterY.toFixed(1)}) rotate(${cuffAngleDeg.toFixed(1)})`}
            >
              <rect
                x={-11}
                y={-17}
                width={22}
                height={34}
                rx={6}
                fill="#111318"
                stroke="#E2E8F0"
                strokeWidth={2.2}
              />
              <line
                x1={0}
                y1={-14}
                x2={0}
                y2={14}
                stroke={highlightColor}
                strokeWidth={2.2}
              />
            </g>
            {/* D-ring icon at cable/strap attachment */}
            <circle
              cx={pose.cuffRing.x}
              cy={pose.cuffRing.y}
              r={8.5}
              fill="#111318"
              stroke="#F8FAFC"
              strokeWidth={2.6}
            />
            <circle
              cx={pose.cuffRing.x}
              cy={pose.cuffRing.y}
              r={3}
              fill={highlightColor}
            />

            {/* 8. Clean Anatomical Joint Pivots & Neutral/Bypassed Wrist Indicator */}
            <circle
              cx={pose.shoulder.x}
              cy={pose.shoulder.y}
              r={6}
              fill="#0B0C0E"
              stroke="#CBD5E1"
              strokeWidth={2.2}
            />
            <circle
              cx={pose.elbow.x}
              cy={pose.elbow.y}
              r={5.5}
              fill="#0B0C0E"
              stroke="#CBD5E1"
              strokeWidth={2.2}
            />

            {/* Wrist joint neutral / bypassed halo */}
            <g>
              <circle
                cx={pose.wrist.x}
                cy={pose.wrist.y}
                r={hasWristTelemetry ? 16 : 11}
                fill="rgba(34, 197, 94, 0.14)"
                stroke="#22C55E"
                strokeOpacity={hasWristTelemetry ? 0.85 : 0.45}
                strokeWidth={1.8}
                strokeDasharray="4 3"
              />
              <circle
                cx={pose.wrist.x}
                cy={pose.wrist.y}
                r={4.5}
                fill="#22C55E"
              />
            </g>
          </svg>
        </div>

        {/* Bottom Telemetry Badges (up to 2 crisp biomechanical callout badges) */}
        {telemetryBadges.length > 0 ? (
          <div
            style={{
              display: "flex",
              flexDirection: telemetryBadges.length === 2 ? "row" : "column",
              gap: 12,
              opacity: telemetryProgress,
              transform: `translate3d(0px, ${interpolate(telemetryProgress, [0, 1], [16, 0]).toFixed(2)}px, 0px)`,
            }}
          >
            {telemetryBadges.map((badge, idx) => {
              const isWrist = badge.kind === "wrist";
              const isAdvantage = badge.kind === "advantage";
              const peakGlow =
                isAdvantage ? 0.35 + angles.contractionIntensity * 0.65 : 1;
              const borderColor = isWrist
                ? "rgba(34, 197, 94, 0.55)"
                : isAdvantage
                  ? colorWithOpacity(highlightColor, 0.45 + peakGlow * 0.5)
                  : theme.surface_border;
              const dotColor = isWrist
                ? "#22C55E"
                : isAdvantage
                  ? highlightColor
                  : "#94A3B8";

              return (
                <div
                  key={`${badge.kind}-${idx}`}
                  style={{
                    flex: 1,
                    backgroundColor: cardBg,
                    border: `${theme.line_width}px solid ${borderColor}`,
                    borderRadius: Math.min(18, theme.card_radius),
                    padding: "16px 18px",
                    display: "flex",
                    alignItems: "center",
                    gap: 12,
                    backdropFilter: "blur(14px)",
                    boxShadow: isAdvantage
                      ? `0 0 ${Math.round(14 + angles.contractionIntensity * 18)}px ${colorWithOpacity(highlightColor, 0.14 + angles.contractionIntensity * 0.24)}`
                      : "none",
                  }}
                >
                  <span
                    style={{
                      width: 12,
                      height: 12,
                      borderRadius: 999,
                      backgroundColor: dotColor,
                      flexShrink: 0,
                      boxShadow: `0 0 10px ${dotColor}`,
                    }}
                  />
                  <div
                    style={{
                      fontFamily: theme.font_mono,
                      fontSize: 19,
                      fontWeight: 800,
                      letterSpacing: "0.04em",
                      lineHeight: 1.25,
                      color: theme.text_primary,
                      textTransform: "uppercase",
                    }}
                  >
                    {badge.label}
                  </div>
                </div>
              );
            })}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
