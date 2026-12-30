import type React from "react";
import {
  AbsoluteFill,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type {
  BackdropProps,
  CalloutOverlayProps,
  ComparisonFrameProps,
  CtaCardProps,
  HeadlineCardProps,
  MetricBadgeProps,
} from "../../engine/types";
import {
  NATIVE_UGC_TOKENS as T,
  UGC_CYAN,
  UGC_YELLOW,
} from "./tokens";

export const NativeUgcBackdrop: React.FC<BackdropProps> = ({
  variant = "proof",
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const drift = interpolate(frame, [0, Math.max(1, durationInFrames)], [0, 70]);

  const primaryGlow =
    variant === "hook"
      ? "rgba(254, 44, 85, 0.28)"
      : variant === "cta"
        ? "rgba(37, 244, 238, 0.22)"
        : "rgba(254, 44, 85, 0.18)";

  return (
    <AbsoluteFill
      style={{
        backgroundColor: T.canvasBackground,
        overflow: "hidden",
      }}
    >
      {/* Blurred dark creator ambient light bokeh */}
      <div
        style={{
          position: "absolute",
          top: 120,
          left: -140,
          width: 780,
          height: 780,
          borderRadius: "50%",
          background: `radial-gradient(circle, ${primaryGlow} 0%, rgba(11,12,16,0) 68%)`,
          filter: "blur(42px)",
          translate: `${drift * 0.4}px ${drift * 0.5}px`,
        }}
      />
      <div
        style={{
          position: "absolute",
          bottom: 180,
          right: -140,
          width: 720,
          height: 720,
          borderRadius: "50%",
          background:
            "radial-gradient(circle, rgba(37, 244, 238, 0.18) 0%, rgba(11,12,16,0) 68%)",
          filter: "blur(48px)",
          translate: `${-drift * 0.35}px ${-drift * 0.4}px`,
        }}
      />
      {/* Subtle dark vignette for foreground pill pop */}
      <AbsoluteFill
        style={{
          background:
            "radial-gradient(circle at 50% 45%, rgba(0,0,0,0) 35%, rgba(0,0,0,0.58) 100%)",
        }}
      />
    </AbsoluteFill>
  );
};

export const NativeUgcHeadlineCard: React.FC<HeadlineCardProps> = ({
  eyebrow,
  headline,
  highlightWord,
  subline,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const pop = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 220 },
  });

  // Split headline into 2 native TikTok pill rows for authentic punchy framing
  const words = headline.trim().split(/\s+/);
  const splitIdx = Math.ceil(words.length / 2);
  const lines =
    words.length > 3
      ? [words.slice(0, splitIdx).join(" "), words.slice(splitIdx).join(" ")]
      : [headline];

  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        gap: 12,
        textAlign: "center",
        opacity: interpolate(pop, [0, 1], [0, 1]),
        scale: String(interpolate(pop, [0, 1], [0.88, 1])),
      }}
    >
      {eyebrow ? (
        <div
          style={{
            backgroundColor: T.accent,
            color: T.accentContrast,
            fontFamily: T.displayFont,
            fontSize: 22,
            fontWeight: 800,
            letterSpacing: "0.04em",
            textTransform: "uppercase",
            padding: "8px 20px",
            borderRadius: 999,
            boxShadow: "0 8px 24px rgba(254, 44, 85, 0.35)",
          }}
        >
          {eyebrow}
        </div>
      ) : null}

      <div
        style={{
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: 8,
        }}
      >
        {lines.map((line, index) => {
          const isAccentLine =
            Boolean(highlightWord) &&
            line.toLowerCase().includes(highlightWord!.toLowerCase());
          return (
            <div
              key={`${line}-${index}`}
              style={{
                backgroundColor: isAccentLine ? UGC_YELLOW : T.surfaceAlt,
                color: "#111216",
                fontFamily: T.displayFont,
                fontSize: 48,
                fontWeight: 800,
                lineHeight: 1.12,
                padding: "12px 24px",
                borderRadius: 18,
                boxShadow: "0 10px 28px rgba(0, 0, 0, 0.45)",
              }}
            >
              {line}
            </div>
          );
        })}
      </div>

      {subline ? (
        <div
          style={{
            marginTop: 4,
            backgroundColor: "rgba(17, 18, 22, 0.78)",
            border: `1px solid ${T.border}`,
            color: T.textPrimary,
            fontFamily: T.bodyFont,
            fontSize: 24,
            fontWeight: 700,
            padding: "10px 20px",
            borderRadius: 14,
          }}
        >
          {subline}
        </div>
      ) : null}
    </div>
  );
};

export const NativeUgcCalloutOverlay: React.FC<CalloutOverlayProps> = ({
  label,
  value,
  anchor = "left",
  delayFrames = 6,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const localFrame = Math.max(0, frame - delayFrames);

  const pop = spring({
    frame: localFrame,
    fps,
    config: { damping: 12, stiffness: 230 },
  });

  const tilt = anchor === "left" ? -2.2 : 2.2;

  return (
    <div
      style={{
        alignSelf: anchor === "left" ? "flex-start" : "flex-end",
        display: "inline-flex",
        alignItems: "center",
        gap: 14,
        backgroundColor: T.accent,
        color: T.accentContrast,
        borderRadius: 999,
        padding: "14px 26px",
        boxShadow: "0 12px 30px rgba(254, 44, 85, 0.4)",
        opacity: interpolate(pop, [0, 1], [0, 1]),
        scale: String(interpolate(pop, [0, 1], [0.75, 1])),
        rotate: `${tilt}deg`,
      }}
    >
      <span
        style={{
          fontFamily: T.monoFont,
          fontSize: 18,
          textTransform: "uppercase",
          backgroundColor: "rgba(0,0,0,0.28)",
          padding: "5px 12px",
          borderRadius: 999,
        }}
      >
        {label}
      </span>
      <span
        style={{
          fontFamily: T.displayFont,
          fontSize: 28,
          fontWeight: 800,
        }}
      >
        {value}
      </span>
    </div>
  );
};

export const NativeUgcMetricBadge: React.FC<MetricBadgeProps> = ({
  value,
  label,
  accentLabel,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const pop = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 210 },
  });

  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 18,
        backgroundColor: "rgba(17, 18, 22, 0.90)",
        border: `2px solid ${UGC_CYAN}`,
        borderRadius: 20,
        padding: "18px 24px",
        boxShadow: "0 12px 30px rgba(0, 0, 0, 0.5)",
        opacity: interpolate(pop, [0, 1], [0, 1]),
        scale: String(interpolate(pop, [0, 1], [0.9, 1])),
      }}
    >
      <div
        style={{
          backgroundColor: UGC_CYAN,
          color: "#090B0E",
          fontFamily: T.displayFont,
          fontSize: 34,
          fontWeight: 800,
          padding: "10px 18px",
          borderRadius: 14,
        }}
      >
        {value}
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
        {accentLabel ? (
          <span
            style={{
              fontFamily: T.monoFont,
              fontSize: 18,
              color: UGC_YELLOW,
              textTransform: "uppercase",
            }}
          >
            {accentLabel}
          </span>
        ) : null}
        <span
          style={{
            fontFamily: T.displayFont,
            fontSize: 28,
            fontWeight: 700,
            color: T.textPrimary,
          }}
        >
          {label}
        </span>
      </div>
    </div>
  );
};

export const NativeUgcComparisonFrame: React.FC<ComparisonFrameProps> = ({
  leftLabel,
  rightLabel,
  verdictBadge,
  leftSlot,
  rightSlot,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const badgePop = spring({
    frame: Math.max(0, frame - 8),
    fps,
    config: { damping: 13, stiffness: 220 },
  });

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        flex: 1,
        display: "flex",
        flexDirection: "row",
        gap: 14,
      }}
    >
      <div
        style={{
          position: "relative",
          flex: 1,
          borderRadius: 20,
          overflow: "hidden",
          border: `2px solid ${T.border}`,
        }}
      >
        {leftSlot}
        <div
          style={{
            position: "absolute",
            top: 14,
            left: 14,
            backgroundColor: "rgba(17, 18, 22, 0.88)",
            color: T.textPrimary,
            fontFamily: T.displayFont,
            fontSize: 22,
            fontWeight: 800,
            padding: "8px 16px",
            borderRadius: 12,
          }}
        >
          {leftLabel}
        </div>
      </div>

      <div
        style={{
          position: "relative",
          flex: 1,
          borderRadius: 20,
          overflow: "hidden",
          border: `2.5px solid ${UGC_CYAN}`,
        }}
      >
        {rightSlot}
        <div
          style={{
            position: "absolute",
            top: 14,
            right: 14,
            backgroundColor: T.accent,
            color: T.accentContrast,
            fontFamily: T.displayFont,
            fontSize: 22,
            fontWeight: 800,
            padding: "8px 16px",
            borderRadius: 12,
          }}
        >
          {rightLabel}
        </div>
      </div>

      {/* Centered floating verdict sticker */}
      <div
        style={{
          position: "absolute",
          left: "50%",
          bottom: 20,
          translate: "-50% 0px",
          backgroundColor: UGC_YELLOW,
          color: "#111216",
          fontFamily: T.displayFont,
          fontSize: 26,
          fontWeight: 800,
          padding: "10px 24px",
          borderRadius: 999,
          boxShadow: "0 10px 26px rgba(0,0,0,0.5)",
          scale: String(interpolate(badgePop, [0, 1], [0.7, 1])),
          opacity: interpolate(badgePop, [0, 1], [0, 1]),
        }}
      >
        {verdictBadge}
      </div>
    </div>
  );
};

export const NativeUgcCtaCard: React.FC<CtaCardProps> = ({
  headline,
  subline,
  pillText,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const enter = spring({
    frame,
    fps,
    config: { damping: 14, stiffness: 200 },
  });

  const pulse = 1 + Math.sin((frame / fps) * Math.PI * 3) * 0.025;

  return (
    <div
      style={{
        backgroundColor: "rgba(17, 18, 22, 0.92)",
        border: `2px solid ${T.border}`,
        borderRadius: 26,
        padding: "34px 30px",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        textAlign: "center",
        gap: 16,
        opacity: interpolate(enter, [0, 1], [0, 1]),
        scale: String(interpolate(enter, [0, 1], [0.9, 1])),
      }}
    >
      <div
        style={{
          fontFamily: T.displayFont,
          fontSize: 48,
          fontWeight: 800,
          lineHeight: 1.12,
          color: T.textPrimary,
        }}
      >
        {headline}
      </div>

      <div
        style={{
          fontFamily: T.bodyFont,
          fontSize: 25,
          fontWeight: 500,
          color: T.textSecondary,
          lineHeight: 1.35,
        }}
      >
        {subline}
      </div>

      <div
        style={{
          marginTop: 10,
          backgroundColor: T.accent,
          color: T.accentContrast,
          fontFamily: T.displayFont,
          fontSize: 28,
          fontWeight: 800,
          padding: "16px 34px",
          borderRadius: 999,
          boxShadow: "0 12px 32px rgba(254, 44, 85, 0.45)",
          scale: String(pulse),
        }}
      >
        {pillText}
      </div>
    </div>
  );
};
