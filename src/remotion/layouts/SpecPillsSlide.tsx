import type React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { getMotionPresetProfile } from "../../presets/motionPresets";
import { TIKTOK_SAFE_BOUNDS } from "../../presets/safeZones";
import { colorWithOpacity } from "../../themes/themes";
import type { SlideLayoutProps } from "./HeroHookSlide";

/**
 * `spec_pills` layout:
 * Staggered animated feature stack cleanly positioned inside TikTok Shop safe bounds.
 */
export const SpecPillsSlide: React.FC<SlideLayoutProps> = ({
  copy,
  theme,
  motionPreset,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const profile = getMotionPresetProfile(motionPreset);
  const cardBg = colorWithOpacity(theme.surface_color, theme.card_opacity);

  const headerProgress = spring({
    frame,
    fps,
    config: { damping: profile.springDamping, stiffness: profile.springStiffness },
  });

  const pills = copy.spec_pills ?? [];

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
        {/* Top Header */}
        <div
          style={{
            backgroundColor: cardBg,
            border: `${theme.line_width}px solid ${theme.surface_border}`,
            borderRadius: theme.card_radius,
            padding: "20px 26px",
            backdropFilter: "blur(12px)",
            opacity: headerProgress,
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
                marginBottom: 6,
              }}
            >
              {copy.badge}
            </div>
          ) : null}
          {copy.headline ? (
            <div
              style={{
                fontFamily: theme.font_display,
                fontSize: 50,
                fontWeight: 800,
                lineHeight: 1.08,
                letterSpacing: "-0.025em",
                color: theme.text_primary,
              }}
            >
              {copy.headline}
            </div>
          ) : null}
        </div>

        {/* Staggered Spec Pill Stack */}
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          {pills.map((label, idx) => {
            const p = spring({
              frame: Math.max(0, frame - (6 + idx * 7)),
              fps,
              config: {
                damping: profile.springDamping,
                stiffness: profile.springStiffness,
              },
            });

            return (
              <div
                key={`pill-${idx}`}
                style={{
                  display: "flex",
                  alignItems: "center",
                  gap: 16,
                  backgroundColor: cardBg,
                  border: `${theme.line_width}px solid ${theme.surface_border}`,
                  borderLeft: `5px solid ${theme.accent_color}`,
                  borderRadius: theme.card_radius,
                  padding: "16px 22px",
                  backdropFilter: "blur(14px)",
                  opacity: p,
                  transform: `translate3d(${interpolate(p, [0, 1], [-22, 0]).toFixed(2)}px, 0px, 0px)`,
                }}
              >
                <div
                  style={{
                    fontFamily: theme.font_mono,
                    fontSize: 20,
                    fontWeight: 800,
                    color: theme.accent_color,
                    minWidth: 36,
                  }}
                >
                  {String(idx + 1).padStart(2, "0")}
                </div>
                <div
                  style={{
                    fontFamily: theme.font_body,
                    fontSize: 27,
                    fontWeight: 700,
                    color: theme.text_primary,
                  }}
                >
                  {label}
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </AbsoluteFill>
  );
};
