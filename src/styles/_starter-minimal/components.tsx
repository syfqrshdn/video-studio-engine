import type React from "react";
import {
  AbsoluteFill,
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type {
  BackdropProps,
  CalloutOverlayProps,
  CtaCardProps,
  HeadlineCardProps,
  MetricBadgeProps,
} from "../../engine/types";
import { MINIMAL_HIGHLIGHTER, MINIMAL_TOKENS as T } from "./tokens";

export const MinimalBackdrop: React.FC<BackdropProps> = ({
  variant = "proof",
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const orbY = interpolate(frame, [0, Math.max(1, durationInFrames)], [0, 56]);

  const wash =
    variant === "hook"
      ? "rgba(255, 90, 54, 0.12)"
      : variant === "cta"
        ? "rgba(255, 225, 77, 0.24)"
        : "rgba(214, 203, 186, 0.30)";

  return (
    <AbsoluteFill
      style={{
        backgroundColor: T.canvasBackground,
        overflow: "hidden",
      }}
    >
      {/* Subtle warm editorial wash */}
      <div
        style={{
          position: "absolute",
          top: -120,
          left: -120,
          width: 960,
          height: 960,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${wash} 0%, rgba(247, 244, 238, 0) 68%)`,
          translate: `0px ${orbY}px`,
        }}
      />

      {/* Thin editorial margin hairlines */}
      <div
        style={{
          position: "absolute",
          left: 36,
          top: 0,
          bottom: 0,
          width: 1,
          backgroundColor: "rgba(20, 20, 19, 0.08)",
        }}
      />
      <div
        style={{
          position: "absolute",
          right: 36,
          top: 0,
          bottom: 0,
          width: 1,
          backgroundColor: "rgba(20, 20, 19, 0.08)",
        }}
      />
    </AbsoluteFill>
  );
};

export const MinimalHeadlineCard: React.FC<HeadlineCardProps> = ({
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
    config: { damping: 18, stiffness: 170 },
  });

  const swipeProgress = interpolate(frame, [8, 28], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  const parts =
    highlightWord && headline.includes(highlightWord)
      ? headline.split(highlightWord)
      : null;

  return (
    <div
      style={{
        backgroundColor: T.surface,
        border: `2.5px solid ${T.border}`,
        borderRadius: T.radius,
        boxShadow: "8px 8px 0px #141413",
        padding: "28px 30px",
        opacity: interpolate(enter, [0, 1], [0, 1]),
        translate: `0px ${interpolate(enter, [0, 1], [24, 0])}px`,
      }}
    >
      {eyebrow ? (
        <div
          style={{
            display: "inline-block",
            backgroundColor: T.surfaceAlt,
            border: `1.5px solid ${T.border}`,
            borderRadius: 999,
            padding: "6px 16px",
            fontFamily: T.monoFont,
            fontSize: 20,
            fontWeight: 700,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
            color: T.textPrimary,
            marginBottom: 16,
          }}
        >
          {eyebrow}
        </div>
      ) : null}

      <div
        style={{
          fontFamily: T.displayFont,
          fontSize: 58,
          fontWeight: 800,
          lineHeight: 1.08,
          letterSpacing: "-0.03em",
          color: T.textPrimary,
        }}
      >
        {parts ? (
          <>
            {parts[0]}
            <span
              style={{
                position: "relative",
                display: "inline-block",
                padding: "0 8px",
                zIndex: 1,
              }}
            >
              <span
                style={{
                  position: "absolute",
                  left: 0,
                  bottom: 4,
                  height: "44%",
                  width: `${swipeProgress * 100}%`,
                  backgroundColor: MINIMAL_HIGHLIGHTER,
                  borderRadius: 6,
                  zIndex: -1,
                }}
              />
              {highlightWord}
            </span>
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
            fontWeight: 500,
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

export const MinimalCalloutOverlay: React.FC<CalloutOverlayProps> = ({
  label,
  value,
  anchor = "left",
  delayFrames = 8,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const localFrame = Math.max(0, frame - delayFrames);

  const pop = spring({
    frame: localFrame,
    fps,
    config: { damping: 14, stiffness: 190 },
  });

  const targetTilt = anchor === "left" ? -1.8 : 1.8;

  return (
    <div
      style={{
        display: "inline-flex",
        flexDirection: "column",
        gap: 6,
        backgroundColor: T.surface,
        border: `2.5px solid ${T.border}`,
        borderRadius: 16,
        boxShadow: "6px 6px 0px #141413",
        padding: "16px 24px",
        alignSelf: anchor === "left" ? "flex-start" : "flex-end",
        opacity: interpolate(pop, [0, 1], [0, 1]),
        scale: String(interpolate(pop, [0, 1], [0.88, 1])),
        rotate: `${interpolate(pop, [0, 1], [targetTilt * 2.5, targetTilt])}deg`,
      }}
    >
      <div
        style={{
          fontFamily: T.monoFont,
          fontSize: 18,
          fontWeight: 700,
          textTransform: "uppercase",
          letterSpacing: "0.07em",
          color: T.accent,
        }}
      >
        {label}
      </div>
      <div
        style={{
          fontFamily: T.displayFont,
          fontSize: 32,
          fontWeight: 800,
          color: T.textPrimary,
          lineHeight: 1.15,
        }}
      >
        {value}
      </div>
    </div>
  );
};

export const MinimalMetricBadge: React.FC<MetricBadgeProps> = ({
  value,
  label,
  accentLabel,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const pop = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 180 },
  });

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        justifyContent: "space-between",
        gap: 20,
        backgroundColor: T.surface,
        border: `2.5px solid ${T.border}`,
        borderRadius: 18,
        boxShadow: "6px 6px 0px #141413",
        padding: "20px 26px",
        opacity: interpolate(pop, [0, 1], [0, 1]),
        translate: `0px ${interpolate(pop, [0, 1], [16, 0])}px`,
      }}
    >
      <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {accentLabel ? (
          <span
            style={{
              fontFamily: T.monoFont,
              fontSize: 18,
              fontWeight: 700,
              color: T.accent,
              textTransform: "uppercase",
              letterSpacing: "0.06em",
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
          }}
        >
          {label}
        </span>
      </div>

      <div
        style={{
          backgroundColor: MINIMAL_HIGHLIGHTER,
          border: `2px solid ${T.border}`,
          borderRadius: 12,
          padding: "12px 20px",
          fontFamily: T.displayFont,
          fontSize: 38,
          fontWeight: 800,
          color: T.textPrimary,
        }}
      >
        {value}
      </div>
    </div>
  );
};

export const MinimalCtaCard: React.FC<CtaCardProps> = ({
  headline,
  subline,
  pillText,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 165 },
  });

  return (
    <div
      style={{
        backgroundColor: T.surface,
        border: `3px solid ${T.border}`,
        borderRadius: 22,
        boxShadow: "10px 10px 0px #141413",
        padding: "36px 32px",
        display: "flex",
        flexDirection: "column",
        alignItems: "flex-start",
        gap: 18,
        opacity: interpolate(enter, [0, 1], [0, 1]),
        rotate: `${interpolate(enter, [0, 1], [-2.5, -0.8])}deg`,
      }}
    >
      <div
        style={{
          fontFamily: T.displayFont,
          fontSize: 52,
          fontWeight: 800,
          lineHeight: 1.08,
          letterSpacing: "-0.025em",
          color: T.textPrimary,
        }}
      >
        {headline}
      </div>

      <div
        style={{
          fontFamily: T.bodyFont,
          fontSize: 26,
          fontWeight: 500,
          color: T.textSecondary,
          lineHeight: 1.35,
        }}
      >
        {subline}
      </div>

      <div
        style={{
          marginTop: 8,
          display: "inline-flex",
          alignItems: "center",
          gap: 14,
          backgroundColor: T.textPrimary,
          color: T.surface,
          fontFamily: T.displayFont,
          fontSize: 28,
          fontWeight: 800,
          padding: "16px 28px",
          borderRadius: 999,
        }}
      >
        <span
          style={{
            width: 14,
            height: 14,
            borderRadius: "50%",
            backgroundColor: T.accent,
            display: "inline-block",
          }}
        />
        {pillText}
      </div>
    </div>
  );
};
