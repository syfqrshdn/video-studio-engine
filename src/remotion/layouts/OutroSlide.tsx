import type React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { getMotionPresetProfile } from "../../presets/motionPresets";
import { TIKTOK_SAFE_BOUNDS } from "../../presets/safeZones";
import type {
  ClosingStyle,
  OutroSizingCard,
  VariantKey,
} from "../../schema/projectSchema";
import { colorWithOpacity } from "../../themes/themes";
import type { SlideLayoutProps } from "./HeroHookSlide";

export type OutroSlideProps = SlideLayoutProps & {
  readonly closingStyle: ClosingStyle;
  readonly variant: VariantKey;
  readonly isImageless?: boolean;
  readonly outroCard?: OutroSizingCard;
};

export const OUTRO_TEXT_FADE_LEAD_SEC = 0.3;
export const OUTRO_TEXT_FADE_HOLD_TAIL_SEC = 0.14;

/**
 * Returns true only when `cta_label` has non-whitespace text to render.
 */
export function shouldRenderOutroCta(ctaLabel?: string): boolean {
  return Boolean(ctaLabel && ctaLabel.trim().length > 0);
}

/**
 * Returns true when `outro` should render the native dark-mode sizing/spec graphic card
 * instead of relying on a background photograph.
 */
export function shouldRenderNativeOutroCard(
  isImageless?: boolean,
  outroCard?: OutroSizingCard,
): boolean {
  return Boolean(isImageless || outroCard);
}

/**
 * Resolves explicit sizing range copy from `outro_card` with zero hardcoded
 * fallback dimensions (prevents contradictory sizing text when omitted).
 */
export function resolveOutroSizingRange(outroCard?: OutroSizingCard): {
  readonly rangeLabel: string;
  readonly rangeValue: string;
  readonly fitNote: string;
  readonly hasSizingText: boolean;
} {
  const rangeLabel = outroCard?.range_label?.trim() ?? "";
  const rangeValue = outroCard?.range_value?.trim() ?? "";
  const fitNote = outroCard?.fit_note?.trim() ?? "";
  return {
    rangeLabel,
    rangeValue,
    fitNote,
    hasSizingText: Boolean(rangeLabel || rangeValue || fitNote),
  };
}

/**
 * Fades out Slide 5 / outro text starting 0.3s before the slide ends, reaching
 * opacity 0 cleanly before the seamless loop bridge brings in Slide 1 text.
 */
export function computeOutroTextExitOpacity(
  frame: number,
  slideDurationInFrames: number,
  fps: number,
  fadeLeadSec: number = OUTRO_TEXT_FADE_LEAD_SEC,
): number {
  if (slideDurationInFrames <= 1 || fps <= 0) return 1;
  const leadFrames = Math.max(2, Math.round(fps * fadeLeadSec));
  const tailHoldFrames = Math.max(
    1,
    Math.min(leadFrames - 1, Math.round(fps * OUTRO_TEXT_FADE_HOLD_TAIL_SEC)),
  );
  const fadeStart = Math.max(
    0,
    Math.min(slideDurationInFrames - 2, slideDurationInFrames - leadFrames),
  );
  const fadeEnd = Math.max(
    fadeStart + 1,
    Math.min(slideDurationInFrames - 1, slideDurationInFrames - tailHoldFrames),
  );
  return interpolate(frame, [fadeStart, fadeEnd], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
}

const NativeMeasurementSvg: React.FC<{
  readonly kind: "wrist_measure" | "waist_measure";
  readonly accentColor: string;
  readonly drawProgress: number;
}> = ({ kind, accentColor, drawProgress }) => {
  const bandDash = 260;
  const dashOffset = Math.max(0, bandDash * (1 - drawProgress));

  if (kind === "waist_measure") {
    return (
      <svg viewBox="0 0 360 220" width="320" height="196" style={{ display: "block" }}>
        {/* Minimalist anatomical waist silhouette */}
        <path
          d="M 108 24 C 120 68, 128 96, 122 128 C 116 156, 108 178, 104 202 M 252 24 C 240 68, 232 96, 238 128 C 244 156, 252 178, 256 202"
          fill="none"
          stroke="#94A3B8"
          strokeWidth={2.4}
          strokeLinecap="round"
        />
        {/* Animated circumference tape loop */}
        <ellipse
          cx={180}
          cy={118}
          rx={72}
          ry={22}
          fill={colorWithOpacity(accentColor, 0.1)}
          stroke={accentColor}
          strokeWidth={3.2}
          strokeDasharray={bandDash}
          strokeDashoffset={dashOffset}
        />
        {/* Ruler ticks along tape front */}
        {[-44, -22, 0, 22, 44].map((dx) => (
          <line
            key={dx}
            x1={180 + dx}
            y1={132}
            x2={180 + dx}
            y2={141}
            stroke="#F8FAFC"
            strokeOpacity={0.75 * drawProgress}
            strokeWidth={1.8}
          />
        ))}
        {/* Measurement dimension arrows */}
        <line
          x1={76}
          y1={118}
          x2={100}
          y2={118}
          stroke="#CBD5E1"
          strokeWidth={2}
        />
        <line
          x1={260}
          y1={118}
          x2={284}
          y2={118}
          stroke="#CBD5E1"
          strokeWidth={2}
        />
      </svg>
    );
  }

  return (
    <svg viewBox="0 0 360 220" width="320" height="196" style={{ display: "block" }}>
      {/* Minimalist anatomical forearm -> wrist -> relaxed open palm silhouette */}
      <path
        d="M 46 82 C 92 78, 134 86, 174 90 C 204 92, 232 82, 260 66 C 272 60, 282 68, 274 79 L 256 94 C 282 92, 308 94, 322 101 C 328 104, 326 113, 316 115 L 270 116 L 314 124 C 320 126, 318 134, 308 135 L 254 134 C 228 138, 198 136, 174 134 C 134 138, 92 146, 46 142"
        fill="#16181E"
        stroke="#94A3B8"
        strokeWidth={2.4}
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      {/* Animated wrist-circumference tape band */}
      <ellipse
        cx={176}
        cy={112}
        rx={22}
        ry={44}
        fill={colorWithOpacity(accentColor, 0.12)}
        stroke={accentColor}
        strokeWidth={3.4}
        strokeDasharray={bandDash}
        strokeDashoffset={dashOffset}
      />
      {/* Crisp caliper measurement lines & tick marks */}
      <line
        x1={176}
        y1={42}
        x2={176}
        y2={64}
        stroke="#F8FAFC"
        strokeOpacity={0.75 * drawProgress}
        strokeWidth={2}
        strokeDasharray="3 3"
      />
      <line
        x1={176}
        y1={160}
        x2={176}
        y2={184}
        stroke="#F8FAFC"
        strokeOpacity={0.75 * drawProgress}
        strokeWidth={2}
        strokeDasharray="3 3"
      />
      {[-16, -6, 4, 14].map((dy) => (
        <line
          key={dy}
          x1={192}
          y1={112 + dy}
          x2={200}
          y2={112 + dy}
          stroke="#F8FAFC"
          strokeOpacity={0.8 * drawProgress}
          strokeWidth={1.8}
        />
      ))}
      <circle cx={176} cy={68} r={4.5} fill={accentColor} opacity={drawProgress} />
      <circle cx={176} cy={156} r={4.5} fill={accentColor} opacity={drawProgress} />
    </svg>
  );
};

/**
 * `outro` layout:
 * Supports all 3 closing_style modes strictly inside the TikTok Shop safe zone:
 *   - `seamless_loop`: Clean closing settle matching Slide 1 framing for loop replay.
 *   - `angle_aware`: Soft-sell (`*_soft`) displays an organic sizing/detail prompt;
 *     Hard-sell (`*_hard`) displays an animated yellow-basket directional cue + promo pill.
 *   - `yellow_basket_cue`: Always renders the animated directional beg kuning cue card.
 *
 * When `image === ""` (imageless) or `outroCard` is provided, renders a clean native
 * dark-mode sizing/measurement card in the middle safe zone with zero clashing supplier charts.
 * When `cta_label` is empty or omitted, no CTA pill/cue container is rendered.
 * All overlay text fades out 0.3s before the end so it never double-flashes over Slide 1.
 */
export const OutroSlide: React.FC<OutroSlideProps> = ({
  copy,
  theme,
  motionPreset,
  slideDurationInFrames,
  closingStyle,
  variant,
  isImageless = false,
  outroCard,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const profile = getMotionPresetProfile(motionPreset);
  const cardBg = colorWithOpacity(theme.surface_color, theme.card_opacity);

  const isHardSell = variant.endsWith("_hard");
  const isBm = variant.startsWith("bm_");
  const showYellowBasketCue =
    closingStyle === "yellow_basket_cue" ||
    (closingStyle === "angle_aware" && isHardSell);

  const headlineText = copy.headline?.trim() || copy.h1?.trim() || "";
  const subheadlineText = copy.subheadline?.trim() || copy.sub?.trim() || "";
  const trimmedCtaLabel = copy.cta_label?.trim() ?? "";
  const trimmedPromoPill = copy.promo_pill?.trim() ?? "";
  const hasCtaLabel = shouldRenderOutroCta(copy.cta_label);
  const hasPromoPill = trimmedPromoPill.length > 0 && showYellowBasketCue;
  const hasTopCard = Boolean(copy.badge?.trim() || headlineText || subheadlineText);
  const showNativeCard = shouldRenderNativeOutroCard(isImageless, outroCard);
  const specPills = (copy.spec_pills ?? []).filter((p) => p.trim().length > 0);

  const headerProgress = spring({
    frame,
    fps,
    config: { damping: profile.springDamping, stiffness: profile.springStiffness },
  });
  const nativeCardProgress = spring({
    frame: Math.max(0, frame - 4),
    fps,
    config: { damping: profile.springDamping, stiffness: profile.springStiffness },
  });
  const ctaProgress = spring({
    frame: Math.max(0, frame - 8),
    fps,
    config: { damping: profile.springDamping, stiffness: profile.springStiffness },
  });
  const exitOpacity = computeOutroTextExitOpacity(
    frame,
    slideDurationInFrames,
    fps,
  );

  const arrowBounceY = Math.sin((frame / fps) * Math.PI * 3.5) * 7;
  const graphicMode = outroCard?.graphic ?? (outroCard ? "wrist_measure" : "none");
  const { rangeLabel, rangeValue, fitNote, hasSizingText } =
    resolveOutroSizingRange(outroCard);

  return (
    <AbsoluteFill style={{ pointerEvents: "none", opacity: exitOpacity }}>
      <div
        style={{
          position: "absolute",
          left: TIKTOK_SAFE_BOUNDS.left,
          top: TIKTOK_SAFE_BOUNDS.top + 16,
          width: TIKTOK_SAFE_BOUNDS.width,
          height: TIKTOK_SAFE_BOUNDS.height - 32,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
          gap: 18,
        }}
      >
        {/* Top Summary Card */}
        {hasTopCard ? (
          <div
            style={{
              backgroundColor: cardBg,
              border: `${theme.line_width}px solid ${theme.surface_border}`,
              borderRadius: theme.card_radius,
              padding: "24px 28px",
              backdropFilter: "blur(14px)",
              opacity: headerProgress,
              transform: `translate3d(0px, ${interpolate(headerProgress, [0, 1], [18, 0]).toFixed(2)}px, 0px)`,
            }}
          >
            {copy.badge?.trim() ? (
              <div
                style={{
                  fontFamily: theme.font_mono,
                  fontSize: 19,
                  fontWeight: 700,
                  letterSpacing: "0.09em",
                  textTransform: "uppercase",
                  color: theme.accent_color,
                  marginBottom: 8,
                }}
              >
                {copy.badge}
              </div>
            ) : null}

            {headlineText ? (
              <div
                style={{
                  fontFamily: theme.font_display,
                  fontSize: 54,
                  fontWeight: 900,
                  lineHeight: 1.06,
                  letterSpacing: "-0.025em",
                  color: theme.text_primary,
                }}
              >
                {headlineText}
              </div>
            ) : null}

            {subheadlineText ? (
              <div
                style={{
                  marginTop: 10,
                  fontFamily: theme.font_body,
                  fontSize: 27,
                  fontWeight: 600,
                  lineHeight: 1.3,
                  color: theme.text_secondary,
                }}
              >
                {subheadlineText}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Clean Native Dark-Mode Sizing / Measurement Card (when imageless or outro_card set) */}
        {showNativeCard && (graphicMode !== "none" || hasSizingText || specPills.length > 0) ? (
          <div
            style={{
              flex: 1,
              minHeight: 0,
              backgroundColor: cardBg,
              border: `${theme.line_width}px solid ${theme.surface_border}`,
              borderRadius: theme.card_radius,
              padding: "28px 30px",
              backdropFilter: "blur(14px)",
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              justifyContent: "center",
              gap: 20,
              opacity: nativeCardProgress,
              transform: `translate3d(0px, ${interpolate(nativeCardProgress, [0, 1], [22, 0]).toFixed(2)}px, 0px)`,
            }}
          >
            {graphicMode !== "none" ? (
              <div
                style={{
                  width: "100%",
                  borderRadius: Math.max(12, theme.card_radius - 6),
                  backgroundColor: "rgba(11, 12, 14, 0.72)",
                  border: "1px solid rgba(255, 255, 255, 0.1)",
                  padding: "16px 20px",
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "center",
                }}
              >
                <NativeMeasurementSvg
                  kind={graphicMode}
                  accentColor={theme.accent_color}
                  drawProgress={nativeCardProgress}
                />
              </div>
            ) : null}

            {hasSizingText ? (
              <div style={{ textAlign: "center" }}>
                {rangeLabel ? (
                  <div
                    style={{
                      fontFamily: theme.font_mono,
                      fontSize: 19,
                      fontWeight: 700,
                      letterSpacing: "0.1em",
                      textTransform: "uppercase",
                      color: theme.text_secondary,
                    }}
                  >
                    {rangeLabel}
                  </div>
                ) : null}
                {rangeValue ? (
                  <div
                    style={{
                      marginTop: rangeLabel ? 6 : 0,
                      fontFamily: theme.font_display,
                      fontSize: 64,
                      fontWeight: 900,
                      lineHeight: 1.0,
                      letterSpacing: "-0.03em",
                      color: theme.text_primary,
                    }}
                  >
                    {rangeValue}
                  </div>
                ) : null}
                {fitNote ? (
                  <div
                    style={{
                      marginTop: 10,
                      fontFamily: theme.font_body,
                      fontSize: 24,
                      fontWeight: 600,
                      color: theme.text_secondary,
                    }}
                  >
                    {fitNote}
                  </div>
                ) : null}
              </div>
            ) : null}

            {specPills.length > 0 ? (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  justifyContent: "center",
                  gap: 10,
                  width: "100%",
                }}
              >
                {specPills.map((pill, idx) => (
                  <div
                    key={`${pill}-${idx}`}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: 10,
                      backgroundColor: "rgba(255, 255, 255, 0.05)",
                      border: `1.5px solid ${theme.surface_border}`,
                      borderRadius: 999,
                      padding: "10px 20px",
                      fontFamily: theme.font_body,
                      fontSize: 22,
                      fontWeight: 700,
                      color: theme.text_primary,
                    }}
                  >
                    <span
                      style={{
                        width: 8,
                        height: 8,
                        borderRadius: 999,
                        backgroundColor: theme.accent_color,
                        flexShrink: 0,
                      }}
                    />
                    {pill}
                  </div>
                ))}
              </div>
            ) : null}
          </div>
        ) : null}

        {/* Bottom Safe-Zone Closing Cue (omitted entirely when cta_label & promo_pill are empty) */}
        {hasPromoPill || hasCtaLabel ? (
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "flex-start",
              gap: 12,
              opacity: ctaProgress,
            }}
          >
            {hasPromoPill ? (
              <div
                style={{
                  backgroundColor: "#FACC15",
                  color: "#0A0A0A",
                  borderRadius: 999,
                  padding: "10px 22px",
                  fontFamily: theme.font_mono,
                  fontSize: 21,
                  fontWeight: 900,
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                }}
              >
                {trimmedPromoPill}
              </div>
            ) : null}

            {hasCtaLabel && showYellowBasketCue ? (
              <div
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: 16,
                  backgroundColor: cardBg,
                  border: "2.5px solid #FACC15",
                  borderRadius: theme.card_radius,
                  padding: "16px 24px",
                  backdropFilter: "blur(14px)",
                }}
              >
                {/* Animated directional arrow pointing down-left toward beg kuning */}
                <div
                  style={{
                    width: 44,
                    height: 44,
                    borderRadius: 12,
                    backgroundColor: "#FACC15",
                    color: "#0A0A0A",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 28,
                    fontWeight: 900,
                    transform: `translate3d(0px, ${arrowBounceY.toFixed(2)}px, 0px)`,
                  }}
                >
                  ↓
                </div>
                <div>
                  <div
                    style={{
                      fontFamily: theme.font_mono,
                      fontSize: 17,
                      fontWeight: 700,
                      letterSpacing: "0.08em",
                      textTransform: "uppercase",
                      color: "#FACC15",
                    }}
                  >
                    {isBm ? "BEG KUNING" : "YELLOW BASKET"}
                  </div>
                  <div
                    style={{
                      fontFamily: theme.font_display,
                      fontSize: 28,
                      fontWeight: 800,
                      color: theme.text_primary,
                    }}
                  >
                    {trimmedCtaLabel}
                  </div>
                </div>
              </div>
            ) : hasCtaLabel ? (
              <div
                style={{
                  backgroundColor: cardBg,
                  border: `${theme.line_width}px solid ${theme.surface_border}`,
                  borderRadius: 999,
                  padding: "14px 26px",
                  backdropFilter: "blur(14px)",
                  fontFamily: theme.font_body,
                  fontSize: 25,
                  fontWeight: 700,
                  color: theme.text_primary,
                }}
              >
                {trimmedCtaLabel}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
