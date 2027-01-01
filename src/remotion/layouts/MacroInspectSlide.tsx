import type React from "react";
import {
  AbsoluteFill,
  Img,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { getMotionPresetProfile } from "../../presets/motionPresets";
import { TIKTOK_SAFE_BOUNDS } from "../../presets/safeZones";
import type {
  MotionPreset,
  SlideConfig,
  VariantCopy,
} from "../../schema/projectSchema";
import { colorWithOpacity, type ResolvedTheme } from "../../themes/themes";

export type MacroInspectSlideProps = {
  readonly slide: SlideConfig;
  readonly copy: VariantCopy;
  readonly theme: ResolvedTheme;
  readonly motionPreset: MotionPreset;
  readonly isFirstSlide: boolean;
  readonly slideDurationInFrames: number;
  readonly assetMap: Record<string, string>;
};

export type MacroInspectFrameState = {
  readonly activeIndex: number;
  readonly localFrame: number;
  readonly localProgress: number;
  /** 3D perspective Y flip in degrees — settles cleanly to 0deg during inspection */
  readonly flipRotateYDeg: number;
  /** Subtle 3D tilt X in degrees — settles cleanly to 0deg */
  readonly flipRotateXDeg: number;
  /** Rack-focus blur in px — always settles cleanly to exact 0px on real product photo */
  readonly blurPx: number;
  /** Subtle macro zoom scale (1.0 .. 1.045) preserving 100% real textures */
  readonly zoomScale: number;
  /** Card opacity (0..1) */
  readonly cardOpacity: number;
  /** Animated SVG vector callout line draw progress (0..1) */
  readonly calloutDraw: number;
};

function clamp(v: number, min: number, max: number): number {
  return Math.max(min, Math.min(max, v));
}

function easeOutCubic(t: number): number {
  const c = clamp(t, 0, 1);
  return 1 - Math.pow(1 - c, 3);
}

/**
 * Deterministic 2.5D macro flip + rack-focus state machine for `macro_inspect`.
 * Guarantees rack-focus blur settles cleanly to `0px` and perspective rotation
 * settles cleanly to `0deg` so real product macro textures remain 100% sharp.
 */
export function computeMacroInspectState(
  frame: number,
  slideDurationInFrames: number,
  itemCount: number,
  fps: number,
): MacroInspectFrameState {
  const safeCount = Math.max(1, itemCount);
  const safeDur = Math.max(1, slideDurationInFrames);
  const segmentFrames = safeDur / safeCount;
  const clampedFrame = clamp(frame, 0, safeDur - 1);
  const activeIndex = Math.min(
    safeCount - 1,
    Math.floor(clampedFrame / segmentFrames),
  );
  const localFrame = clampedFrame - activeIndex * segmentFrames;
  const localProgress = clamp(
    localFrame / Math.max(1, segmentFrames - 1),
    0,
    1,
  );

  // Entrance settles cleanly within ~0.24s (<= 14 frames @ 60fps, or 28% of segment)
  const settleFrames = Math.max(
    4,
    Math.min(Math.round(fps * 0.24), Math.floor(segmentFrames * 0.28)),
  );
  const enterT = easeOutCubic(localFrame / settleFrames);

  // Exit dip only on items before the last item during final 10% of segment
  const hasNext = activeIndex < safeCount - 1;
  const exitFrames = Math.max(
    2,
    Math.min(Math.round(fps * 0.1), Math.floor(segmentFrames * 0.12)),
  );
  const framesRemaining = segmentFrames - localFrame;
  const exitT =
    hasNext && framesRemaining < exitFrames
      ? easeOutCubic(1 - framesRemaining / exitFrames)
      : 0;

  const flipSign = activeIndex % 2 === 0 ? 1 : -1;
  const enterFlipY = (1 - enterT) * 16 * flipSign;
  const exitFlipY = exitT * -14 * flipSign;
  const flipRotateYDeg =
    Math.abs(enterFlipY + exitFlipY) < 0.05 ? 0 : enterFlipY + exitFlipY;
  const flipRotateXDeg = (1 - enterT) * 3.5;

  // Rack-focus blur settles cleanly to exact 0px once enterT >= 0.92
  const rawBlur = (1 - enterT) * 5.5;
  const blurPx = rawBlur < 0.25 ? 0 : Number(rawBlur.toFixed(2));

  // Gentle macro push across the settled hold window
  const zoomScale = 1 + localProgress * 0.045;
  const cardOpacity = clamp(enterT * 1.35, 0, 1) * (1 - exitT * 0.55);
  const calloutDraw = easeOutCubic((localFrame - settleFrames * 0.45) / Math.max(4, settleFrames * 0.8));

  return {
    activeIndex,
    localFrame,
    localProgress,
    flipRotateYDeg,
    flipRotateXDeg,
    blurPx,
    zoomScale,
    cardOpacity,
    calloutDraw,
  };
}

/**
 * `macro_inspect` layout:
 * Showcases 2-3 zoomed-in hardware details from clean real photos/crops in sequence
 * within one slide using smooth 3D perspective flip + rack-focus zoom transitions
 * and crisp vector callout lines, strictly inside TikTok safe bounds.
 */
export const MacroInspectSlide: React.FC<MacroInspectSlideProps> = ({
  slide,
  copy,
  theme,
  motionPreset,
  isFirstSlide,
  slideDurationInFrames,
  assetMap,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const profile = getMotionPresetProfile(motionPreset);
  const items = slide.macro_items ?? [];
  const state = computeMacroInspectState(
    frame,
    slideDurationInFrames,
    items.length,
    fps,
  );
  const activeItem = items[state.activeIndex];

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
  const detailProgress = spring({
    frame: Math.max(0, Math.round(state.localFrame) - 3),
    fps,
    config: {
      damping: profile.springDamping,
      stiffness: profile.springStiffness,
    },
  });

  const cardBg = colorWithOpacity(theme.surface_color, theme.card_opacity);
  const activeImgUrl = activeItem ? assetMap[activeItem.image] : undefined;

  // Alternate subtle reticle anchor position per macro item for visual rhythm
  const reticleX = state.activeIndex % 2 === 0 ? 536 : 330;
  const reticleY = 310;
  const elbowX = state.activeIndex % 2 === 0 ? 632 : 234;
  const elbowY = 472;
  const calloutEndY = 588;
  const pulseRadius = 15 + Math.sin((frame / Math.max(1, fps)) * Math.PI * 4) * 3.5;

  const lineLen =
    Math.hypot(elbowX - reticleX, elbowY - reticleY) +
    Math.abs(calloutEndY - elbowY);

  return (
    <AbsoluteFill
      style={{
        backgroundColor: theme.bg_color,
        background: `radial-gradient(circle at 50% 44%, #171920 0%, ${theme.bg_color} 78%)`,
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

      {/* Strict TikTok Safe-Zone Container (x: 44..910, y: 220..1460) */}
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
        {/* Top Header & Step Progress Indicator */}
        <div
          style={{
            backgroundColor: cardBg,
            border: `${theme.line_width}px solid ${theme.surface_border}`,
            borderRadius: theme.card_radius,
            padding: hasHeader ? "20px 26px" : "14px 22px",
            backdropFilter: "blur(14px)",
            opacity: headerProgress,
            transform: `translate3d(0px, ${interpolate(headerProgress, [0, 1], [16, 0]).toFixed(2)}px, 0px)`,
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 16,
              marginBottom: headlineText ? 8 : 0,
            }}
          >
            <div
              style={{
                fontFamily: theme.font_mono,
                fontSize: 18,
                fontWeight: 700,
                letterSpacing: "0.09em",
                textTransform: "uppercase",
                color: theme.accent_color,
              }}
            >
              {badgeText || "HARDWARE MACRO INSPECT"}
            </div>
            <div
              style={{
                fontFamily: theme.font_mono,
                fontSize: 18,
                fontWeight: 800,
                letterSpacing: "0.08em",
                color: theme.text_secondary,
              }}
            >
              {String(state.activeIndex + 1).padStart(2, "0")} /{" "}
              {String(Math.max(1, items.length)).padStart(2, "0")}
            </div>
          </div>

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
                marginTop: 6,
                fontFamily: theme.font_body,
                fontSize: 23,
                fontWeight: 600,
                lineHeight: 1.3,
                color: theme.text_secondary,
              }}
            >
              {subText}
            </div>
          ) : null}

          {/* Clean multi-step progress track */}
          {items.length > 1 ? (
            <div
              style={{
                display: "flex",
                gap: 8,
                marginTop: 14,
              }}
            >
              {items.map((item, idx) => {
                const fillPct =
                  idx < state.activeIndex
                    ? 100
                    : idx === state.activeIndex
                      ? Math.round(state.localProgress * 100)
                      : 0;
                return (
                  <div
                    key={`${item.title}-${idx}`}
                    style={{
                      flex: 1,
                      height: 5,
                      borderRadius: 999,
                      backgroundColor: "rgba(255, 255, 255, 0.12)",
                      overflow: "hidden",
                    }}
                  >
                    <div
                      style={{
                        width: `${fillPct}%`,
                        height: "100%",
                        backgroundColor: theme.accent_color,
                        borderRadius: 999,
                      }}
                    />
                  </div>
                );
              })}
            </div>
          ) : null}
        </div>

        {/* Center 2.5D Perspective Flip + Rack-Focus Macro Photo Frame */}
        <div
          style={{
            flex: 1,
            minHeight: 0,
            perspective: "1400px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            position: "relative",
          }}
        >
          <div
            style={{
              width: "100%",
              height: "100%",
              position: "relative",
              borderRadius: theme.card_radius,
              overflow: "hidden",
              backgroundColor: "#121316",
              border: `2px solid ${theme.surface_border}`,
              boxShadow: "0 28px 60px rgba(0, 0, 0, 0.55)",
              opacity: state.cardOpacity,
              transform: `rotateY(${state.flipRotateYDeg.toFixed(2)}deg) rotateX(${state.flipRotateXDeg.toFixed(2)}deg)`,
              transformStyle: "preserve-3d",
            }}
          >
            {activeImgUrl ? (
              <Img
                src={activeImgUrl}
                style={{
                  width: "100%",
                  height: "100%",
                  objectFit: "cover",
                  transform: `scale(${state.zoomScale.toFixed(4)})`,
                  filter:
                    state.blurPx > 0 ? `blur(${state.blurPx}px)` : "none",
                }}
              />
            ) : (
              <div
                style={{
                  width: "100%",
                  height: "100%",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                  fontFamily: theme.font_mono,
                  fontSize: 22,
                  color: theme.text_secondary,
                }}
              >
                {activeItem?.image ?? "MACRO PREVIEW"}
              </div>
            )}

            {/* Subtle top/bottom vignette for vector callout legibility */}
            <div
              style={{
                position: "absolute",
                inset: 0,
                background:
                  "linear-gradient(180deg, rgba(11,12,14,0.28) 0%, rgba(11,12,14,0) 30%, rgba(11,12,14,0) 68%, rgba(11,12,14,0.52) 100%)",
                pointerEvents: "none",
              }}
            />

            {/* Crisp Vector Callout Line + Reticle Crosshair Overlay */}
            <svg
              viewBox="0 0 866 600"
              width="100%"
              height="100%"
              preserveAspectRatio="none"
              style={{
                position: "absolute",
                inset: 0,
                pointerEvents: "none",
              }}
            >
              {/* Framing corner brackets */}
              <g stroke="rgba(255, 255, 255, 0.45)" strokeWidth={2.2} fill="none">
                <path d="M 24 56 L 24 24 L 56 24" />
                <path d="M 810 24 L 842 24 L 842 56" />
                <path d="M 24 544 L 24 576 L 56 576" />
                <path d="M 810 576 L 842 576 L 842 544" />
              </g>

              {/* Animated vector callout leader line from macro point to detail card */}
              <path
                d={`M ${reticleX} ${reticleY} L ${elbowX} ${elbowY} L ${elbowX} ${calloutEndY}`}
                fill="none"
                stroke="#F8FAFC"
                strokeWidth={2.6}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={lineLen}
                strokeDashoffset={Math.max(0, lineLen * (1 - state.calloutDraw))}
              />

              {/* Pulsing target reticle dot */}
              <circle
                cx={reticleX}
                cy={reticleY}
                r={pulseRadius}
                fill={colorWithOpacity(theme.accent_color, 0.18)}
                stroke={theme.accent_color}
                strokeWidth={2.2}
                opacity={state.calloutDraw}
              />
              <circle
                cx={reticleX}
                cy={reticleY}
                r={5.5}
                fill="#FFFFFF"
                opacity={state.calloutDraw}
              />
            </svg>
          </div>
        </div>

        {/* Bottom Matte Charcoal Spec / Detail Callout Card */}
        {activeItem ? (
          <div
            style={{
              backgroundColor: cardBg,
              border: `2px solid ${theme.accent_color}`,
              borderRadius: theme.card_radius,
              padding: "22px 26px",
              backdropFilter: "blur(14px)",
              opacity: detailProgress,
              transform: `translate3d(0px, ${interpolate(detailProgress, [0, 1], [18, 0]).toFixed(2)}px, 0px)`,
            }}
          >
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 10,
                fontFamily: theme.font_mono,
                fontSize: 18,
                fontWeight: 800,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                color: theme.accent_color,
                marginBottom: 8,
              }}
            >
              <span>
                {activeItem.badge?.trim() ||
                  `DETAIL ${String(state.activeIndex + 1).padStart(2, "0")}`}
              </span>
            </div>
            <div
              style={{
                fontFamily: theme.font_display,
                fontSize: 40,
                fontWeight: 900,
                lineHeight: 1.08,
                letterSpacing: "-0.02em",
                color: theme.text_primary,
              }}
            >
              {activeItem.title}
            </div>
            <div
              style={{
                marginTop: 8,
                fontFamily: theme.font_body,
                fontSize: 25,
                fontWeight: 600,
                lineHeight: 1.32,
                color: theme.text_secondary,
              }}
            >
              {activeItem.detail}
            </div>
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
