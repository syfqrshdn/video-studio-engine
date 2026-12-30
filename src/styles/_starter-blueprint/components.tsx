import type React from "react";
import { evolvePath } from "@remotion/paths";
import {
  AbsoluteFill,
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "../../engine/safeZones";
import type {
  BackdropProps,
  CalloutOverlayProps,
  CtaCardProps,
  HeadlineCardProps,
  MetricBadgeProps,
} from "../../engine/types";
import { BLUEPRINT_TOKENS as T } from "./tokens";

export const BlueprintBackdrop: React.FC<BackdropProps> = ({
  variant = "proof",
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const gridShift = interpolate(frame, [0, Math.max(1, durationInFrames)], [0, 48]);
  const scanY = interpolate(
    frame % 180,
    [0, 179],
    [-120, CANVAS_HEIGHT + 120],
  );

  const glowColor =
    variant === "hook"
      ? "rgba(56, 189, 248, 0.20)"
      : variant === "cta"
        ? "rgba(14, 165, 233, 0.24)"
        : "rgba(56, 189, 248, 0.14)";

  return (
    <AbsoluteFill
      style={{
        backgroundColor: T.canvasBackground,
        backgroundImage: `radial-gradient(circle at 50% 34%, ${glowColor} 0%, rgba(7, 16, 31, 0) 64%)`,
        overflow: "hidden",
      }}
    >
      {/* Fine CAD drafting grid */}
      <div
        style={{
          position: "absolute",
          inset: -60,
          backgroundImage:
            "linear-gradient(to right, rgba(56, 189, 248, 0.08) 1px, transparent 1px), linear-gradient(to bottom, rgba(56, 189, 248, 0.08) 1px, transparent 1px)",
          backgroundSize: "60px 60px",
          translate: `0px ${gridShift}px`,
        }}
      />

      {/* Major 240px architectural grid */}
      <div
        style={{
          position: "absolute",
          inset: -60,
          backgroundImage:
            "linear-gradient(to right, rgba(56, 189, 248, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(56, 189, 248, 0.14) 1px, transparent 1px)",
          backgroundSize: "240px 240px",
          translate: `0px ${gridShift}px`,
        }}
      />

      {/* Subtle CAD horizontal telemetry scanline */}
      <div
        style={{
          position: "absolute",
          left: 0,
          width: CANVAS_WIDTH,
          height: 3,
          background:
            "linear-gradient(90deg, rgba(56,189,248,0) 0%, rgba(56,189,248,0.45) 50%, rgba(56,189,248,0) 100%)",
          translate: `0px ${scanY}px`,
        }}
      />
    </AbsoluteFill>
  );
};

export const BlueprintHeadlineCard: React.FC<HeadlineCardProps> = ({
  eyebrow,
  headline,
  highlightWord,
  subline,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({
    frame,
    fps,
    config: { damping: 18, stiffness: 180 },
  });

  const parts =
    highlightWord && headline.includes(highlightWord)
      ? headline.split(highlightWord)
      : null;

  return (
    <div
      style={{
        position: "relative",
        backgroundColor: T.surface,
        border: `1.5px solid ${T.border}`,
        borderRadius: T.radius,
        padding: "28px 30px",
        opacity: interpolate(enter, [0, 1], [0, 1]),
        translate: `0px ${interpolate(enter, [0, 1], [28, 0])}px`,
      }}
    >
      {/* CAD corner registration ticks */}
      <div
        style={{
          position: "absolute",
          top: -2,
          left: -2,
          width: 18,
          height: 18,
          borderTop: `3px solid ${T.accent}`,
          borderLeft: `3px solid ${T.accent}`,
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: -2,
          right: -2,
          width: 18,
          height: 18,
          borderBottom: `3px solid ${T.accent}`,
          borderRight: `3px solid ${T.accent}`,
        }}
      />

      {eyebrow ? (
        <div
          style={{
            display: "inline-flex",
            alignItems: "center",
            gap: 10,
            fontFamily: T.monoFont,
            fontSize: 22,
            fontWeight: 700,
            letterSpacing: "0.1em",
            textTransform: "uppercase",
            color: T.accent,
            marginBottom: 14,
          }}
        >
          <span
            style={{
              width: 10,
              height: 10,
              borderRadius: "50%",
              backgroundColor: T.accent,
              display: "inline-block",
            }}
          />
          {eyebrow}
        </div>
      ) : null}

      <div
        style={{
          fontFamily: T.displayFont,
          fontSize: 58,
          fontWeight: 700,
          lineHeight: 1.08,
          letterSpacing: "-0.02em",
          color: T.textPrimary,
        }}
      >
        {parts ? (
          <>
            {parts[0]}
            <span style={{ color: T.accent }}>{highlightWord}</span>
            {parts.slice(1).join(highlightWord)}
          </>
        ) : (
          headline
        )}
      </div>

      {subline ? (
        <div
          style={{
            marginTop: 14,
            fontFamily: T.bodyFont,
            fontSize: 26,
            fontWeight: 400,
            lineHeight: 1.35,
            color: T.textSecondary,
          }}
        >
          {subline}
        </div>
      ) : null}
    </div>
  );
};

export const BlueprintCalloutOverlay: React.FC<CalloutOverlayProps> = ({
  label,
  value,
  anchor = "left",
  delayFrames = 6,
}) => {
  const frame = useCurrentFrame();
  const localFrame = Math.max(0, frame - delayFrames);

  const lineProgress = interpolate(localFrame, [0, 22], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  const lPath =
    anchor === "left"
      ? "M 14 70 L 58 22 L 220 22"
      : "M 226 70 L 182 22 L 20 22";
  const evolved = evolvePath(lineProgress, lPath);

  const cardOpacity = interpolate(localFrame, [10, 24], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <div
      style={{
        display: "flex",
        flexDirection: anchor === "left" ? "row" : "row-reverse",
        alignItems: "center",
        gap: 14,
      }}
    >
      <svg width="240" height="84" viewBox="0 0 240 84" fill="none">
        <circle
          cx={anchor === "left" ? 14 : 226}
          cy={70}
          r={7}
          fill={T.accent}
          opacity={lineProgress > 0.02 ? 1 : 0}
        />
        <circle
          cx={anchor === "left" ? 14 : 226}
          cy={70}
          r={13}
          stroke={T.accent}
          strokeWidth={1.5}
          opacity={lineProgress * 0.45}
        />
        <path
          d={lPath}
          stroke={T.accent}
          strokeWidth={2.5}
          strokeLinecap="round"
          strokeLinejoin="round"
          strokeDasharray={evolved.strokeDasharray}
          strokeDashoffset={evolved.strokeDashoffset}
        />
      </svg>

      <div
        style={{
          backgroundColor: T.surfaceAlt,
          border: `1.5px solid ${T.border}`,
          borderRadius: 10,
          padding: "14px 20px",
          opacity: cardOpacity,
          translate: `0px ${interpolate(cardOpacity, [0, 1], [10, 0])}px`,
          minWidth: 260,
        }}
      >
        <div
          style={{
            fontFamily: T.monoFont,
            fontSize: 18,
            color: T.accent,
            letterSpacing: "0.08em",
            textTransform: "uppercase",
          }}
        >
          {label}
        </div>
        <div
          style={{
            marginTop: 4,
            fontFamily: T.displayFont,
            fontSize: 30,
            fontWeight: 700,
            color: T.textPrimary,
          }}
        >
          {value}
        </div>
      </div>
    </div>
  );
};

export const BlueprintMetricBadge: React.FC<MetricBadgeProps> = ({
  value,
  label,
  accentLabel,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const progress = spring({
    frame,
    fps,
    config: { damping: 20, stiffness: 120 },
  });

  const radius = 44;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - 0.82 * progress);

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 22,
        backgroundColor: T.surface,
        border: `1.5px solid ${T.border}`,
        borderRadius: T.radius,
        padding: "18px 24px",
      }}
    >
      {/* Telemetry ring */}
      <div style={{ position: "relative", width: 104, height: 104 }}>
        <svg width="104" height="104" viewBox="0 0 104 104">
          <circle
            cx="52"
            cy="52"
            r={radius}
            fill="none"
            stroke="rgba(56, 189, 248, 0.18)"
            strokeWidth="7"
          />
          <circle
            cx="52"
            cy="52"
            r={radius}
            fill="none"
            stroke={T.accent}
            strokeWidth="7"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 52 52)"
          />
        </svg>
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: T.monoFont,
            fontSize: 22,
            fontWeight: 700,
            color: T.textPrimary,
          }}
        >
          {value}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {accentLabel ? (
          <span
            style={{
              fontFamily: T.monoFont,
              fontSize: 18,
              color: T.accent,
              letterSpacing: "0.08em",
              textTransform: "uppercase",
            }}
          >
            {accentLabel}
          </span>
        ) : null}
        <span
          style={{
            fontFamily: T.displayFont,
            fontSize: 30,
            fontWeight: 700,
            color: T.textPrimary,
            lineHeight: 1.15,
          }}
        >
          {label}
        </span>
      </div>
    </div>
  );
};

export const BlueprintCtaCard: React.FC<CtaCardProps> = ({
  headline,
  subline,
  pillText,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 160 },
  });

  return (
    <div
      style={{
        backgroundColor: T.surfaceAlt,
        border: `2px solid ${T.accent}`,
        borderRadius: 20,
        padding: "36px 32px",
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        gap: 18,
        opacity: interpolate(enter, [0, 1], [0, 1]),
        scale: String(interpolate(enter, [0, 1], [0.94, 1])),
      }}
    >
      <div
        style={{
          fontFamily: T.displayFont,
          fontSize: 52,
          fontWeight: 700,
          lineHeight: 1.1,
          color: T.textPrimary,
        }}
      >
        {headline}
      </div>

      <div
        style={{
          fontFamily: T.bodyFont,
          fontSize: 26,
          color: T.textSecondary,
          lineHeight: 1.35,
        }}
      >
        {subline}
      </div>

      <div
        style={{
          marginTop: 8,
          backgroundColor: T.accent,
          color: T.accentContrast,
          fontFamily: T.monoFont,
          fontSize: 26,
          fontWeight: 700,
          letterSpacing: "0.06em",
          textTransform: "uppercase",
          padding: "16px 28px",
          borderRadius: 10,
        }}
      >
        {pillText}
      </div>
    </div>
  );
};
