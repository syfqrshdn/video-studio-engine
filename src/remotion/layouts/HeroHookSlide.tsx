import type React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { getMotionPresetProfile } from "../../presets/motionPresets";
import { TIKTOK_SAFE_BOUNDS } from "../../presets/safeZones";
import type { MotionPreset, VariantCopy } from "../../schema/projectSchema";
import { colorWithOpacity, type ResolvedTheme } from "../../themes/themes";

export type SlideLayoutProps = {
  readonly copy: VariantCopy;
  readonly theme: ResolvedTheme;
  readonly motionPreset: MotionPreset;
  readonly isFirstSlide: boolean;
  readonly slideDurationInFrames: number;
};

/**
 * `hero_hook` layout:
 * High-impact scroll-stopping opener strictly inside TikTok safe bounds.
 * Frame 0 on slide 1 renders at 100% visibility with zero fade-in delay.
 */
export const HeroHookSlide: React.FC<SlideLayoutProps> = ({
  copy,
  theme,
  motionPreset,
  isFirstSlide,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const profile = getMotionPresetProfile(motionPreset);

  const progress = isFirstSlide
    ? 1
    : spring({
        frame,
        fps,
        config: {
          damping: profile.springDamping,
          stiffness: profile.springStiffness,
        },
      });

  const subProgress = isFirstSlide
    ? 1
    : spring({
        frame: Math.max(0, frame - 6),
        fps,
        config: {
          damping: profile.springDamping,
          stiffness: profile.springStiffness,
        },
      });

  const cardBg = colorWithOpacity(theme.surface_color, theme.card_opacity);

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      <div
        style={{
          position: "absolute",
          left: TIKTOK_SAFE_BOUNDS.left,
          top: TIKTOK_SAFE_BOUNDS.top + 18,
          width: TIKTOK_SAFE_BOUNDS.width,
          height: TIKTOK_SAFE_BOUNDS.height - 36,
          display: "flex",
          flexDirection: "column",
          justifyContent: "space-between",
        }}
      >
        {/* Top Hero Hook Card */}
        <div
          style={{
            backgroundColor: cardBg,
            border: `${theme.line_width}px solid ${theme.surface_border}`,
            borderRadius: theme.card_radius,
            padding: "26px 30px",
            backdropFilter: "blur(14px)",
            opacity: progress,
            transform: `translate3d(0px, ${interpolate(progress, [0, 1], [24, 0]).toFixed(2)}px, 0px)`,
          }}
        >
          {copy.badge ? (
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 10,
                padding: "7px 16px",
                borderRadius: 999,
                backgroundColor: colorWithOpacity(theme.accent_color, 0.16),
                border: `1.5px solid ${theme.accent_color}`,
                color: theme.accent_color,
                fontFamily: theme.font_mono,
                fontSize: 20,
                fontWeight: 700,
                letterSpacing: "0.09em",
                textTransform: "uppercase",
                marginBottom: 14,
              }}
            >
              <span
                style={{
                  width: 8,
                  height: 8,
                  borderRadius: 999,
                  backgroundColor: theme.accent_color,
                }}
              />
              <span>{copy.badge}</span>
            </div>
          ) : null}

          {copy.headline ? (
            <div
              style={{
                fontFamily: theme.font_display,
                fontSize: 64,
                fontWeight: 900,
                lineHeight: 1.04,
                letterSpacing: "-0.03em",
                color: theme.text_primary,
              }}
            >
              {copy.headline}
            </div>
          ) : null}

          {copy.subheadline ? (
            <div
              style={{
                marginTop: 14,
                fontFamily: theme.font_body,
                fontSize: 30,
                fontWeight: 600,
                lineHeight: 1.28,
                color: theme.text_secondary,
                opacity: subProgress,
              }}
            >
              {copy.subheadline}
            </div>
          ) : null}
        </div>

        {/* Optional Bottom Safe-Zone Promo / CTA Pill */}
        {copy.promo_pill?.trim() || copy.cta_label?.trim() ? (
          <div style={{ display: "flex", flexWrap: "wrap", gap: 12 }}>
            {copy.promo_pill?.trim() ? (
              <div
                style={{
                  backgroundColor: theme.accent_color,
                  color: theme.text_on_accent,
                  borderRadius: 999,
                  padding: "13px 26px",
                  fontFamily: theme.font_mono,
                  fontSize: 22,
                  fontWeight: 800,
                  letterSpacing: "0.06em",
                  textTransform: "uppercase",
                  opacity: subProgress,
                }}
              >
                {copy.promo_pill}
              </div>
            ) : null}
            {copy.cta_label?.trim() ? (
              <div
                style={{
                  backgroundColor: cardBg,
                  border: `${theme.line_width}px solid ${theme.surface_border}`,
                  color: theme.text_primary,
                  borderRadius: 999,
                  padding: "13px 26px",
                  fontFamily: theme.font_body,
                  fontSize: 24,
                  fontWeight: 700,
                  backdropFilter: "blur(12px)",
                  opacity: subProgress,
                }}
              >
                {copy.cta_label}
              </div>
            ) : null}
          </div>
        ) : null}
      </div>
    </AbsoluteFill>
  );
};
