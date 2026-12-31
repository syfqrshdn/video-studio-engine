import type React from "react";
import { AbsoluteFill, interpolate, spring, useCurrentFrame, useVideoConfig } from "remotion";
import { getGridZoneGeometry } from "../../presets/gridZones";
import { getMotionPresetProfile } from "../../presets/motionPresets";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  TIKTOK_SAFE_BOUNDS,
} from "../../presets/safeZones";
import { colorWithOpacity } from "../../themes/themes";
import type { SlideLayoutProps } from "./HeroHookSlide";

/**
 * `callout_pointers` layout:
 * Renders animated thin technical leader lines, pulsing anchor dots, and
 * glass/blueprint cards auto-routed to safe-zone-clamped Grid Preset Zones.
 */
export const CalloutPointersSlide: React.FC<SlideLayoutProps> = ({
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

  const callouts = copy.callouts ?? [];

  return (
    <AbsoluteFill style={{ pointerEvents: "none" }}>
      {/* Top Safe-Zone Title Bar */}
      {copy.headline || copy.badge ? (
        <div
          style={{
            position: "absolute",
            left: TIKTOK_SAFE_BOUNDS.left,
            top: TIKTOK_SAFE_BOUNDS.top + 16,
            width: TIKTOK_SAFE_BOUNDS.width,
            backgroundColor: cardBg,
            border: `${theme.line_width}px solid ${theme.surface_border}`,
            borderRadius: theme.card_radius,
            padding: "20px 26px",
            backdropFilter: "blur(12px)",
            opacity: headerProgress,
            transform: `translate3d(0px, ${interpolate(headerProgress, [0, 1], [16, 0]).toFixed(2)}px, 0px)`,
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

      {/* Animated Technical Leader Lines + Pulsing Anchor Dots */}
      <svg
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        viewBox={`0 0 ${CANVAS_WIDTH} ${CANVAS_HEIGHT}`}
        style={{ position: "absolute", inset: 0 }}
      >
        {callouts.map((item, idx) => {
          const geom = getGridZoneGeometry(item.zone);
          const delay = 6 + idx * 8;
          const lineProgress = interpolate(frame, [delay, delay + 14], [0, 1], {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          });

          const cardCenterX = geom.cardBox.x + geom.cardBox.width / 2;
          const cardEdgeY =
            geom.cardBox.y + geom.cardBox.height < geom.anchor.y
              ? geom.cardBox.y + geom.cardBox.height
              : geom.cardBox.y;

          const pathD = `M ${geom.anchor.x} ${geom.anchor.y} L ${geom.elbow.x} ${geom.elbow.y} L ${cardCenterX} ${cardEdgeY}`;
          const pathLen = 600;
          const pulse = 1 + Math.sin((frame / fps) * Math.PI * 3 + idx) * 0.28;

          return (
            <g key={`${item.zone}-${idx}`}>
              <path
                d={pathD}
                fill="none"
                stroke={theme.accent_color}
                strokeWidth={theme.line_width}
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeDasharray={pathLen}
                strokeDashoffset={pathLen * (1 - lineProgress)}
                opacity={lineProgress}
              />
              {/* Pulsing outer halo */}
              <circle
                cx={geom.anchor.x}
                cy={geom.anchor.y}
                r={15 * pulse}
                fill={colorWithOpacity(theme.accent_color, 0.24)}
                opacity={lineProgress}
              />
              {/* Crisp solid core dot */}
              <circle
                cx={geom.anchor.x}
                cy={geom.anchor.y}
                r={7}
                fill={theme.accent_color}
                stroke={theme.text_primary}
                strokeWidth={2}
                opacity={lineProgress}
              />
            </g>
          );
        })}
      </svg>

      {/* Safe-Zone-Clamped Callout Label Cards */}
      {callouts.map((item, idx) => {
        const geom = getGridZoneGeometry(item.zone);
        const delay = 10 + idx * 8;
        const cardProgress = spring({
          frame: Math.max(0, frame - delay),
          fps,
          config: { damping: profile.springDamping, stiffness: profile.springStiffness },
        });

        return (
          <div
            key={`card-${item.zone}-${idx}`}
            style={{
              position: "absolute",
              left: geom.cardBox.x,
              top: geom.cardBox.y,
              width: geom.cardBox.width,
              minHeight: geom.cardBox.height,
              backgroundColor: cardBg,
              border: `${theme.line_width}px solid ${theme.accent_color}`,
              borderRadius: Math.max(10, theme.card_radius - 2),
              padding: "14px 18px",
              backdropFilter: "blur(14px)",
              display: "flex",
              flexDirection: "column",
              justifyContent: "center",
              textAlign: geom.align,
              opacity: cardProgress,
              transform: `translate3d(0px, ${interpolate(cardProgress, [0, 1], [12, 0]).toFixed(2)}px, 0px)`,
            }}
          >
            <div
              style={{
                fontFamily: theme.font_mono,
                fontSize: 23,
                fontWeight: 800,
                letterSpacing: "0.04em",
                color: theme.text_primary,
                textTransform: "uppercase",
              }}
            >
              {item.label}
            </div>
            {item.sublabel ? (
              <div
                style={{
                  marginTop: 4,
                  fontFamily: theme.font_body,
                  fontSize: 20,
                  fontWeight: 500,
                  lineHeight: 1.25,
                  color: theme.text_secondary,
                }}
              >
                {item.sublabel}
              </div>
            ) : null}
          </div>
        );
      })}
    </AbsoluteFill>
  );
};
