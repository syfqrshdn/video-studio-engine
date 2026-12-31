import type React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { getMotionPresetProfile } from "../../presets/motionPresets";
import { TIKTOK_SAFE_BOUNDS } from "../../presets/safeZones";
import { colorWithOpacity } from "../../themes/themes";
import type { SlideLayoutProps } from "./HeroHookSlide";

/**
 * `comparison_split` layout:
 * Crisp side-by-side spec/variant comparison cards strictly inside the TikTok safe zone.
 */
export const ComparisonSplitSlide: React.FC<SlideLayoutProps> = ({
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
  const leftProgress = spring({
    frame: Math.max(0, frame - 6),
    fps,
    config: { damping: profile.springDamping, stiffness: profile.springStiffness },
  });
  const rightProgress = spring({
    frame: Math.max(0, frame - 12),
    fps,
    config: { damping: profile.springDamping, stiffness: profile.springStiffness },
  });

  const cmp = copy.comparison ?? {
    left_title: "STANDARD",
    left_specs: ["Basic spec"],
    right_title: "PRO SPEC",
    right_specs: ["Upgraded spec"],
  };

  const neutralBorder = theme.is_light
    ? "rgba(100, 116, 139, 0.45)"
    : "rgba(148, 163, 184, 0.5)";
  const neutralDivider = theme.is_light
    ? "rgba(100, 116, 139, 0.28)"
    : "rgba(148, 163, 184, 0.34)";
  const neutralTitleColor = theme.is_light ? "#475569" : "#CBD5E1";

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
        {/* Top Headline */}
        {copy.badge?.trim() || copy.headline?.trim() ? (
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
            {copy.badge?.trim() ? (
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
            {copy.headline?.trim() ? (
              <div
                style={{
                  fontFamily: theme.font_display,
                  fontSize: 48,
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
        ) : null}

        {/* Bottom Safe-Zone Side-by-Side Comparison Split */}
        <div
          style={{
            display: "grid",
            gridTemplateColumns: "1fr 1fr",
            gap: 16,
            alignItems: "stretch",
          }}
        >
          {/* Left Column (Accented Variant A) */}
          <div
            style={{
              backgroundColor: cardBg,
              border: `${Math.max(2, theme.line_width)}px solid ${theme.accent_color}`,
              borderRadius: theme.card_radius,
              padding: "20px 22px",
              backdropFilter: "blur(14px)",
              opacity: leftProgress,
              transform: `translate3d(${interpolate(leftProgress, [0, 1], [-18, 0]).toFixed(2)}px, 0px, 0px)`,
            }}
          >
            <div
              style={{
                fontFamily: theme.font_mono,
                fontSize: 22,
                fontWeight: 800,
                letterSpacing: "0.07em",
                textTransform: "uppercase",
                color: theme.accent_color,
                paddingBottom: 12,
                borderBottom: `1.5px solid ${colorWithOpacity(theme.accent_color, 0.45)}`,
                marginBottom: 12,
              }}
            >
              {cmp.left_title}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {cmp.left_specs.map((spec, idx) => (
                <div
                  key={`left-${idx}`}
                  style={{
                    fontFamily: theme.font_body,
                    fontSize: 23,
                    fontWeight: 700,
                    lineHeight: 1.25,
                    color: theme.text_primary,
                  }}
                >
                  • {spec}
                </div>
              ))}
            </div>
          </div>

          {/* Right Column (Clean Neutral Slate/Silver Variant B) */}
          <div
            style={{
              backgroundColor: cardBg,
              border: `${Math.max(2, theme.line_width)}px solid ${neutralBorder}`,
              borderRadius: theme.card_radius,
              padding: "20px 22px",
              backdropFilter: "blur(14px)",
              opacity: rightProgress,
              transform: `translate3d(${interpolate(rightProgress, [0, 1], [18, 0]).toFixed(2)}px, 0px, 0px)`,
            }}
          >
            <div
              style={{
                fontFamily: theme.font_mono,
                fontSize: 22,
                fontWeight: 800,
                letterSpacing: "0.07em",
                textTransform: "uppercase",
                color: neutralTitleColor,
                paddingBottom: 12,
                borderBottom: `1.5px solid ${neutralDivider}`,
                marginBottom: 12,
              }}
            >
              {cmp.right_title}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
              {cmp.right_specs.map((spec, idx) => (
                <div
                  key={`right-${idx}`}
                  style={{
                    fontFamily: theme.font_body,
                    fontSize: 23,
                    fontWeight: 600,
                    lineHeight: 1.25,
                    color: theme.text_primary,
                  }}
                >
                  • {spec}
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </AbsoluteFill>
  );
};
