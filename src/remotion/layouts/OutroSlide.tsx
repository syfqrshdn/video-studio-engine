import type React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { getMotionPresetProfile } from "../../presets/motionPresets";
import { TIKTOK_SAFE_BOUNDS } from "../../presets/safeZones";
import type { ClosingStyle, VariantKey } from "../../schema/projectSchema";
import { colorWithOpacity } from "../../themes/themes";
import type { SlideLayoutProps } from "./HeroHookSlide";

export type OutroSlideProps = SlideLayoutProps & {
  readonly closingStyle: ClosingStyle;
  readonly variant: VariantKey;
};

/**
 * `outro` layout:
 * Supports all 3 closing_style modes strictly inside the TikTok Shop safe zone:
 *   - `seamless_loop`: Clean closing settle matching Slide 1 framing for loop replay.
 *   - `angle_aware`: Soft-sell (`*_soft`) displays an organic sizing/detail prompt;
 *     Hard-sell (`*_hard`) displays an animated yellow-basket directional cue + promo pill.
 *   - `yellow_basket_cue`: Always renders the animated directional beg kuning cue card.
 */
export const OutroSlide: React.FC<OutroSlideProps> = ({
  copy,
  theme,
  motionPreset,
  closingStyle,
  variant,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const profile = getMotionPresetProfile(motionPreset);
  const cardBg = colorWithOpacity(theme.surface_color, theme.card_opacity);

  const isHardSell = variant.endsWith("_hard");
  const showYellowBasketCue =
    closingStyle === "yellow_basket_cue" ||
    (closingStyle === "angle_aware" && isHardSell);

  const headerProgress = spring({
    frame,
    fps,
    config: { damping: profile.springDamping, stiffness: profile.springStiffness },
  });
  const ctaProgress = spring({
    frame: Math.max(0, frame - 8),
    fps,
    config: { damping: profile.springDamping, stiffness: profile.springStiffness },
  });

  const arrowBounceY = Math.sin((frame / fps) * Math.PI * 3.5) * 7;

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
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
        }}
      >
        {/* Top Summary Card */}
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
          {copy.badge ? (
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

          {copy.headline ? (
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
              {copy.headline}
            </div>
          ) : null}

          {copy.subheadline ? (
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
              {copy.subheadline}
            </div>
          ) : null}
        </div>

        {/* Bottom Safe-Zone Closing Cue (always y <= 1460) */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "flex-start",
            gap: 12,
            opacity: ctaProgress,
          }}
        >
          {copy.promo_pill && showYellowBasketCue ? (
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
              {copy.promo_pill}
            </div>
          ) : null}

          {showYellowBasketCue ? (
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
                  {variant.startsWith("bm_") ? "BEG KUNING" : "YELLOW BASKET"}
                </div>
                <div
                  style={{
                    fontFamily: theme.font_display,
                    fontSize: 28,
                    fontWeight: 800,
                    color: theme.text_primary,
                  }}
                >
                  {copy.cta_label ??
                    (variant.startsWith("bm_")
                      ? "Tekan Beg Kuning Di Bawah"
                      : "Tap Yellow Basket Below")}
                </div>
              </div>
            </div>
          ) : copy.cta_label ? (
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
              {copy.cta_label}
            </div>
          ) : null}
        </div>
      </div>
    </AbsoluteFill>
  );
};
