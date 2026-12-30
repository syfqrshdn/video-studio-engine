import type React from "react";
import {
  AbsoluteFill,
  Easing,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { MediaStage } from "../../engine/MediaStage";
import { SafeFrame } from "../../engine/SafeZoneGuide";
import type { MediaSlotTheme, StyleKit } from "../../engine/types";
import { MINIMAL_HIGHLIGHTER } from "../../styles/_starter-minimal/tokens";
import { toMediaSlotTheme } from "../../styles/registry";
import { ATLAS_COPY } from "./copy";
import { ATLAS_ASSETS } from "./timeline";

export type AtlasVisualMode = "blueprint" | "minimal";

export type AtlasSceneProps = {
  readonly kit: StyleKit;
  readonly mode: AtlasVisualMode;
};

/**
 * Diagonal wipe viewport comparing Beltless -> Belted lift keyframes.
 * Works identically with uploaded JPGs or MediaStage missing-asset placeholders.
 */
const DiagonalCompareViewport: React.FC<{
  readonly beforePath: string;
  readonly afterPath: string;
  readonly beforeSlotLabel: string;
  readonly afterSlotLabel: string;
  readonly beforePill: string;
  readonly afterPill: string;
  readonly kit: StyleKit;
  readonly mode: AtlasVisualMode;
  readonly height: number;
  readonly reverseAngle?: boolean;
}> = ({
  beforePath,
  afterPath,
  beforeSlotLabel,
  afterSlotLabel,
  beforePill,
  afterPill,
  kit,
  mode,
  height,
  reverseAngle = false,
}) => {
  const frame = useCurrentFrame();
  const wipe = interpolate(frame, [48, 114], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  const slotTheme: MediaSlotTheme = toMediaSlotTheme(kit);
  const slant = 16; // diagonal slant in percentage points
  // Sweep cut line from left (-16%) to right (116%) so diagonal fully clears viewport
  const sweep = interpolate(wipe, [0, 1], [-slant, 100 + slant]);
  const topX = Math.max(0, Math.min(100, reverseAngle ? sweep - slant : sweep + slant));
  const botX = Math.max(0, Math.min(100, reverseAngle ? sweep + slant : sweep - slant));

  const afterClip = `polygon(0% 0%, ${topX}% 0%, ${botX}% 100%, 0% 100%)`;
  const isBeltedDominant = wipe > 0.52;

  return (
    <div
      style={{
        position: "relative",
        width: "100%",
        height,
        borderRadius: kit.tokens.radius,
        overflow: "hidden",
        border:
          mode === "minimal"
            ? `3px solid ${kit.tokens.border}`
            : `2px solid ${kit.tokens.border}`,
        boxShadow:
          mode === "minimal" ? "8px 8px 0px #141413" : "0 18px 40px rgba(0,0,0,0.45)",
        boxSizing: "border-box",
      }}
    >
      {/* Base layer: BELTLESS */}
      <AbsoluteFill>
        <MediaStage
          theme={slotTheme}
          objectFit="cover"
          spec={{
            assetPath: beforePath,
            kind: "image",
            slotLabel: beforeSlotLabel,
            hint: "Upload keyframe JPG (auto-crops cleanly inside viewport)",
            scaleRange: [1.0, 1.05],
          }}
        />
      </AbsoluteFill>

      {/* Wiped layer: BELTED */}
      <AbsoluteFill style={{ clipPath: afterClip }}>
        <MediaStage
          theme={{
            ...slotTheme,
            surface:
              mode === "blueprint"
                ? "rgba(12, 34, 68, 0.94)"
                : "rgba(255, 250, 240, 0.96)",
          }}
          objectFit="cover"
          spec={{
            assetPath: afterPath,
            kind: "image",
            slotLabel: afterSlotLabel,
            hint: "Diagonal wipe reveals belted frame",
            scaleRange: [1.02, 1.07],
          }}
        />
      </AbsoluteFill>

      {/* Crisp diagonal wipe divider beam */}
      {wipe > 0.01 && wipe < 0.99 ? (
        <svg
          width="100%"
          height="100%"
          viewBox="0 0 100 100"
          preserveAspectRatio="none"
          style={{ position: "absolute", inset: 0, pointerEvents: "none" }}
        >
          <line
            x1={topX}
            y1={0}
            x2={botX}
            y2={100}
            stroke={mode === "minimal" ? MINIMAL_HIGHLIGHTER : kit.tokens.accent}
            strokeWidth={1.6}
          />
        </svg>
      ) : null}

      {/* Top-left BEFORE pill */}
      <div
        style={{
          position: "absolute",
          top: 18,
          left: 18,
          backgroundColor:
            mode === "minimal"
              ? "#FFFFFF"
              : "rgba(7, 16, 31, 0.88)",
          color:
            mode === "minimal" ? "#141413" : kit.tokens.textSecondary,
          border:
            mode === "minimal"
              ? "2px solid #141413"
              : `1.5px solid ${kit.tokens.border}`,
          fontFamily: kit.tokens.monoFont,
          fontSize: 22,
          fontWeight: 700,
          letterSpacing: "0.08em",
          padding: "8px 18px",
          borderRadius: 999,
          opacity: isBeltedDominant ? 0.65 : 1,
        }}
      >
        {beforePill}
      </div>

      {/* Bottom-right AFTER pill */}
      <div
        style={{
          position: "absolute",
          bottom: 18,
          right: 18,
          backgroundColor: isBeltedDominant
            ? kit.tokens.accent
            : mode === "minimal"
              ? "#FFFFFF"
              : "rgba(7, 16, 31, 0.88)",
          color: isBeltedDominant
            ? kit.tokens.accentContrast
            : kit.tokens.textPrimary,
          border:
            mode === "minimal"
              ? "2px solid #141413"
              : `1.5px solid ${kit.tokens.accent}`,
          fontFamily: kit.tokens.monoFont,
          fontSize: 22,
          fontWeight: 700,
          letterSpacing: "0.08em",
          padding: "8px 20px",
          borderRadius: 999,
          scale: String(isBeltedDominant ? 1.05 : 0.96),
        }}
      >
        {afterPill}
      </div>
    </div>
  );
};

/* ============================================================================
 * BEAT 1 (3.5s net / 222f seq) — Hook: Diagonal Squat Compare
 * ========================================================================== */
export const Beat1HookScene: React.FC<AtlasSceneProps> = ({ kit, mode }) => {
  const frame = useCurrentFrame();
  const { Backdrop, HeadlineCard } = kit.components;
  const copy = ATLAS_COPY.beat1Hook;
  const wipeActive = frame >= 68;

  return (
    <AbsoluteFill>
      <Backdrop variant="hook" />
      <SafeFrame padding={16} style={{ justifyContent: "space-between", gap: 20 }}>
        <HeadlineCard
          eyebrow={copy.subTag}
          headline={copy.headline}
          highlightWord={copy.highlightWord}
        />

        <DiagonalCompareViewport
          beforePath={ATLAS_ASSETS.squatBeltless}
          afterPath={ATLAS_ASSETS.squatBelted}
          beforeSlotLabel="SQUAT — BELTLESS"
          afterSlotLabel="SQUAT — BELTED"
          beforePill={copy.pillBefore}
          afterPill={copy.pillAfter}
          kit={kit}
          mode={mode}
          height={670}
        />

        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 14,
            backgroundColor: kit.tokens.surface,
            border:
              mode === "minimal"
                ? `2.5px solid ${kit.tokens.border}`
                : `1.5px solid ${kit.tokens.border}`,
            borderRadius: kit.tokens.radius,
            boxShadow: mode === "minimal" ? "6px 6px 0px #141413" : undefined,
            padding: "16px 24px",
          }}
        >
          <span
            style={{
              fontFamily: kit.tokens.monoFont,
              fontSize: 22,
              fontWeight: 700,
              color: wipeActive ? kit.tokens.textSecondary : kit.tokens.textPrimary,
            }}
          >
            {copy.pillBefore}
          </span>
          <span
            style={{
              fontFamily: kit.tokens.monoFont,
              fontSize: 22,
              fontWeight: 700,
              color: kit.tokens.accent,
            }}
          >
            ──▶ 360° BRACE ──▶
          </span>
          <span
            style={{
              fontFamily: kit.tokens.monoFont,
              fontSize: 22,
              fontWeight: 700,
              color: wipeActive ? kit.tokens.accent : kit.tokens.textSecondary,
            }}
          >
            {copy.pillAfter}
          </span>
        </div>
      </SafeFrame>
    </AbsoluteFill>
  );
};

/* ============================================================================
 * BEAT 2 (4.0s net / 252f seq) — 45° Torso Mechanism (+15–40% IAP)
 * ========================================================================== */
export const Beat2TorsoScene: React.FC<AtlasSceneProps> = ({ kit, mode }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { Backdrop, HeadlineCard, CalloutOverlay } = kit.components;
  const copy = ATLAS_COPY.beat2Torso;
  const slotTheme = toMediaSlotTheme(kit);

  const beltedReveal = interpolate(frame, [76, 106], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  const ringSpring = spring({
    frame: Math.max(0, frame - 98),
    fps,
    config: { damping: 16, stiffness: 140 },
  });
  const ringPulse = 1 + Math.sin((Math.max(0, frame - 108) / fps) * Math.PI * 2.4) * 0.03;
  const isSecondHeadline = frame >= 94;

  return (
    <AbsoluteFill>
      <Backdrop variant="proof" />
      <SafeFrame padding={16} style={{ justifyContent: "space-between", gap: 18 }}>
        <HeadlineCard
          eyebrow={copy.eyebrow}
          headline={isSecondHeadline ? copy.headlineSecond : copy.headlineFirst}
          highlightWord={isSecondHeadline ? copy.highlightSecond : undefined}
        />

        {/* 45° Torso crossfade stage + 360° rigid-wall vector overlay */}
        <div
          style={{
            position: "relative",
            width: "100%",
            height: 560,
            borderRadius: kit.tokens.radius,
            overflow: "hidden",
            border:
              mode === "minimal"
                ? `3px solid ${kit.tokens.border}`
                : `2px solid ${kit.tokens.border}`,
            boxShadow: mode === "minimal" ? "8px 8px 0px #141413" : undefined,
            boxSizing: "border-box",
          }}
        >
          <AbsoluteFill>
            <MediaStage
              theme={slotTheme}
              objectFit="cover"
              spec={{
                assetPath: ATLAS_ASSETS.torsoBeltless,
                kind: "image",
                slotLabel: "45° TORSO — BELTLESS",
                hint: "Crossfades smoothly into torso-belted.jpg",
                scaleRange: [1.0, 1.04],
              }}
            />
          </AbsoluteFill>

          <AbsoluteFill style={{ opacity: beltedReveal }}>
            <MediaStage
              theme={{
                ...slotTheme,
                surface:
                  mode === "blueprint"
                    ? "rgba(12, 34, 68, 0.95)"
                    : "rgba(255, 250, 240, 0.97)",
              }}
              objectFit="cover"
              spec={{
                assetPath: ATLAS_ASSETS.torsoBelted,
                kind: "image",
                slotLabel: "45° TORSO — BELTED (360° WALL)",
                hint: "45° torso showing belt perimeter bracing",
                scaleRange: [1.0, 1.05],
              }}
            />
          </AbsoluteFill>

          {/* 360° IAP Pressure Ring Overlay */}
          <svg
            width="100%"
            height="100%"
            viewBox="0 0 800 560"
            style={{
              position: "absolute",
              inset: 0,
              pointerEvents: "none",
              opacity: ringSpring,
            }}
          >
            <g
              transform={`translate(400 310) scale(${(0.86 + 0.14 * ringSpring) * ringPulse})`}
            >
              <ellipse
                cx="0"
                cy="0"
                rx="220"
                ry="76"
                fill="none"
                stroke={mode === "minimal" ? MINIMAL_HIGHLIGHTER : kit.tokens.accent}
                strokeWidth="5"
                strokeDasharray="14 10"
              />
              <ellipse
                cx="0"
                cy="0"
                rx="182"
                ry="56"
                fill="none"
                stroke={kit.tokens.accent}
                strokeWidth="2.5"
                opacity="0.7"
              />
              {/* 4 outward 360° IAP pressure chevrons */}
              <path d="M -252 0 L -230 -12 M -252 0 L -230 12" stroke={kit.tokens.accent} strokeWidth="4" strokeLinecap="round" />
              <path d="M 252 0 L 230 -12 M 252 0 L 230 12" stroke={kit.tokens.accent} strokeWidth="4" strokeLinecap="round" />
              <path d="M 0 -100 L -12 -82 M 0 -100 L 12 -82" stroke={kit.tokens.accent} strokeWidth="4" strokeLinecap="round" />
              <path d="M 0 100 L -12 82 M 0 100 L 12 82" stroke={kit.tokens.accent} strokeWidth="4" strokeLinecap="round" />
            </g>
          </svg>

          <div
            style={{
              position: "absolute",
              top: 16,
              right: 16,
              backgroundColor: kit.tokens.accent,
              color: kit.tokens.accentContrast,
              fontFamily: kit.tokens.monoFont,
              fontSize: 20,
              fontWeight: 700,
              padding: "6px 14px",
              borderRadius: 999,
              opacity: ringSpring,
            }}
          >
            360° INTRA-ABDOMINAL PRESSURE
          </div>
        </div>

        <CalloutOverlay
          label={copy.calloutCitation}
          value={copy.calloutValue}
          anchor="left"
          delayFrames={104}
        />
      </SafeFrame>
    </AbsoluteFill>
  );
};

/* ============================================================================
 * BEAT 3 (3.5s net / 222f seq) — Squat Telemetry (Dimmed Backdrop + 2 Gauges)
 * ========================================================================== */
const TelemetryGaugeCard: React.FC<{
  readonly value: string;
  readonly label: string;
  readonly citation: string;
  readonly fillRatio: number;
  readonly delayFrames: number;
  readonly kit: StyleKit;
  readonly mode: AtlasVisualMode;
}> = ({ value, label, citation, fillRatio, delayFrames, kit, mode }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const localFrame = Math.max(0, frame - delayFrames);

  const progress = spring({
    frame: localFrame,
    fps,
    config: { damping: 18, stiffness: 130 },
  });

  const radius = 58;
  const circumference = 2 * Math.PI * radius;
  const dashOffset = circumference * (1 - fillRatio * progress);

  if (mode === "minimal") {
    return (
      <div
        style={{
          backgroundColor: kit.tokens.surface,
          border: `3px solid ${kit.tokens.border}`,
          borderRadius: 20,
          boxShadow: "8px 8px 0px #141413",
          padding: "24px 28px",
          display: "flex",
          flexDirection: "column",
          gap: 16,
          opacity: interpolate(progress, [0, 1], [0, 1]),
          translate: `0px ${interpolate(progress, [0, 1], [20, 0])}px`,
        }}
      >
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            gap: 16,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <span
              style={{
                fontFamily: kit.tokens.monoFont,
                fontSize: 19,
                fontWeight: 700,
                color: kit.tokens.accent,
                textTransform: "uppercase",
              }}
            >
              {citation}
            </span>
            <span
              style={{
                fontFamily: kit.tokens.displayFont,
                fontSize: 34,
                fontWeight: 800,
                color: kit.tokens.textPrimary,
                lineHeight: 1.15,
              }}
            >
              {label}
            </span>
          </div>

          <div
            style={{
              backgroundColor: MINIMAL_HIGHLIGHTER,
              border: `2.5px solid ${kit.tokens.border}`,
              borderRadius: 14,
              padding: "12px 22px",
              fontFamily: kit.tokens.displayFont,
              fontSize: 44,
              fontWeight: 800,
              color: kit.tokens.textPrimary,
              whiteSpace: "nowrap",
            }}
          >
            {value}
          </div>
        </div>

        {/* Crisp horizontal editorial meter bar */}
        <div
          style={{
            width: "100%",
            height: 20,
            borderRadius: 999,
            backgroundColor: kit.tokens.surfaceAlt,
            border: `2px solid ${kit.tokens.border}`,
            overflow: "hidden",
          }}
        >
          <div
            style={{
              width: `${fillRatio * progress * 100}%`,
              height: "100%",
              backgroundColor: kit.tokens.accent,
              borderRadius: 999,
            }}
          />
        </div>
      </div>
    );
  }

  // Blueprint CAD telemetry ring gauge
  return (
    <div
      style={{
        display: "flex",
        alignItems: "center",
        gap: 26,
        backgroundColor: "rgba(11, 23, 45, 0.92)",
        border: `2px solid ${kit.tokens.border}`,
        borderRadius: kit.tokens.radius,
        padding: "24px 28px",
        opacity: interpolate(progress, [0, 1], [0, 1]),
        translate: `0px ${interpolate(progress, [0, 1], [22, 0])}px`,
      }}
    >
      <div style={{ position: "relative", width: 140, height: 140, flexShrink: 0 }}>
        <svg width="140" height="140" viewBox="0 0 140 140">
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke="rgba(56, 189, 248, 0.18)"
            strokeWidth="10"
          />
          <circle
            cx="70"
            cy="70"
            r={radius}
            fill="none"
            stroke={kit.tokens.accent}
            strokeWidth="10"
            strokeLinecap="round"
            strokeDasharray={circumference}
            strokeDashoffset={dashOffset}
            transform="rotate(-90 70 70)"
          />
        </svg>
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            fontFamily: kit.tokens.monoFont,
            fontSize: 28,
            fontWeight: 700,
            color: kit.tokens.textPrimary,
          }}
        >
          {value}
        </div>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <span
          style={{
            fontFamily: kit.tokens.monoFont,
            fontSize: 20,
            fontWeight: 700,
            color: kit.tokens.accent,
            letterSpacing: "0.06em",
            textTransform: "uppercase",
          }}
        >
          {citation}
        </span>
        <span
          style={{
            fontFamily: kit.tokens.displayFont,
            fontSize: 36,
            fontWeight: 700,
            color: kit.tokens.textPrimary,
            lineHeight: 1.15,
          }}
        >
          {label}
        </span>
      </div>
    </div>
  );
};

export const Beat3TelemetryScene: React.FC<AtlasSceneProps> = ({ kit, mode }) => {
  const { Backdrop, HeadlineCard } = kit.components;
  const copy = ATLAS_COPY.beat3Telemetry;
  const slotTheme = toMediaSlotTheme(kit);

  return (
    <AbsoluteFill>
      <Backdrop variant="proof" />

      {/* Full-bleed dimmed squat-belted.jpg backdrop */}
      <AbsoluteFill style={{ opacity: mode === "blueprint" ? 0.28 : 0.22 }}>
        <MediaStage
          theme={{ ...slotTheme, borderRadius: 0 }}
          objectFit="cover"
          spec={{
            assetPath: ATLAS_ASSETS.squatBelted,
            kind: "image",
            slotLabel: "SQUAT TELEMETRY BACKDROP",
            scaleRange: [1.04, 1.1],
          }}
        />
      </AbsoluteFill>

      {/* Atmospheric contrast veil */}
      <AbsoluteFill
        style={{
          backgroundColor:
            mode === "blueprint"
              ? "rgba(7, 16, 31, 0.70)"
              : "rgba(247, 244, 238, 0.78)",
        }}
      />

      <SafeFrame padding={16} style={{ justifyContent: "space-between", gap: 22 }}>
        <HeadlineCard eyebrow={copy.eyebrow} headline={copy.headline} />

        <div style={{ display: "flex", flexDirection: "column", gap: 24 }}>
          <TelemetryGaugeCard
            value={copy.gauge1Value}
            label={copy.gauge1Label}
            citation={copy.gauge1Citation}
            fillRatio={copy.gauge1Fill}
            delayFrames={6}
            kit={kit}
            mode={mode}
          />
          <TelemetryGaugeCard
            value={copy.gauge2Value}
            label={copy.gauge2Label}
            citation={copy.gauge2Citation}
            fillRatio={copy.gauge2Fill}
            delayFrames={24}
            kit={kit}
            mode={mode}
          />
        </div>

        <div
          style={{
            backgroundColor:
              mode === "minimal" ? kit.tokens.textPrimary : kit.tokens.surfaceAlt,
            color: mode === "minimal" ? kit.tokens.surface : kit.tokens.textPrimary,
            border: `2px solid ${kit.tokens.accent}`,
            borderRadius: kit.tokens.radius,
            padding: "20px 26px",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            gap: 14,
            fontFamily: kit.tokens.displayFont,
            fontSize: 30,
            fontWeight: 700,
          }}
        >
          <span
            style={{
              width: 14,
              height: 14,
              borderRadius: "50%",
              backgroundColor: kit.tokens.accent,
              display: "inline-block",
            }}
          />
          {copy.footerNote}
        </div>
      </SafeFrame>
    </AbsoluteFill>
  );
};

/* ============================================================================
 * BEAT 4 (4.0s net / 252f seq) — Worm's-Eye Diagonal Deadlift Compare
 * ========================================================================== */
export const Beat4DeadliftScene: React.FC<AtlasSceneProps> = ({ kit, mode }) => {
  const frame = useCurrentFrame();
  const { Backdrop, HeadlineCard } = kit.components;
  const copy = ATLAS_COPY.beat4Deadlift;
  const beltedHighlighted = frame >= 82;

  return (
    <AbsoluteFill>
      <Backdrop variant="proof" />
      <SafeFrame padding={16} style={{ justifyContent: "space-between", gap: 18 }}>
        <HeadlineCard
          eyebrow={copy.eyebrow}
          headline={copy.headline}
          highlightWord={copy.highlightWord}
        />

        <DiagonalCompareViewport
          beforePath={ATLAS_ASSETS.deadliftBeltless}
          afterPath={ATLAS_ASSETS.deadliftBelted}
          beforeSlotLabel="DEADLIFT — BELTLESS"
          afterSlotLabel="DEADLIFT — BELTED"
          beforePill={copy.calloutBeforeTitle}
          afterPill={copy.calloutAfterTitle}
          kit={kit}
          mode={mode}
          height={590}
          reverseAngle
        />

        <div style={{ display: "flex", flexDirection: "row", gap: 16 }}>
          <div
            style={{
              flex: 1,
              backgroundColor: kit.tokens.surface,
              border:
                mode === "minimal"
                  ? `2.5px solid ${kit.tokens.border}`
                  : `1.5px solid ${kit.tokens.border}`,
              borderRadius: kit.tokens.radius,
              padding: "18px 20px",
              opacity: beltedHighlighted ? 0.68 : 1,
            }}
          >
            <div
              style={{
                fontFamily: kit.tokens.monoFont,
                fontSize: 20,
                fontWeight: 700,
                color: kit.tokens.textSecondary,
              }}
            >
              {copy.calloutBeforeTitle}
            </div>
            <div
              style={{
                marginTop: 8,
                fontFamily: kit.tokens.displayFont,
                fontSize: 28,
                fontWeight: 700,
                color: kit.tokens.textPrimary,
                lineHeight: 1.2,
              }}
            >
              {copy.calloutBeforeBody}
            </div>
          </div>

          <div
            style={{
              flex: 1.25,
              backgroundColor:
                mode === "minimal" ? MINIMAL_HIGHLIGHTER : kit.tokens.surfaceAlt,
              border: `2.5px solid ${
                mode === "minimal" ? kit.tokens.border : kit.tokens.accent
              }`,
              boxShadow: mode === "minimal" ? "6px 6px 0px #141413" : undefined,
              borderRadius: kit.tokens.radius,
              padding: "18px 20px",
              scale: String(beltedHighlighted ? 1.02 : 0.98),
            }}
          >
            <div
              style={{
                fontFamily: kit.tokens.monoFont,
                fontSize: 20,
                fontWeight: 700,
                color: mode === "minimal" ? kit.tokens.accent : kit.tokens.accent,
              }}
            >
              {copy.calloutAfterTitle}
            </div>
            <div
              style={{
                marginTop: 8,
                fontFamily: kit.tokens.displayFont,
                fontSize: 28,
                fontWeight: 800,
                color: mode === "minimal" ? "#141413" : kit.tokens.textPrimary,
                lineHeight: 1.2,
              }}
            >
              {copy.calloutAfterBody}
            </div>
          </div>
        </div>
      </SafeFrame>
    </AbsoluteFill>
  );
};

/* ============================================================================
 * BEAT 5 (2.5s net / 162f seq) — Deadlift Fit Tip Card (Contrast Flip!)
 * - t01 (_starter-blueprint): Light graph-paper CAD contrast
 * - t02 (_starter-minimal): High-contrast dark ink editorial contrast
 * ========================================================================== */
export const Beat5TipScene: React.FC<AtlasSceneProps> = ({ kit, mode }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const copy = ATLAS_COPY.beat5Tip;

  const enter = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 170 },
  });

  const isLightGraphPaper = mode === "blueprint";

  const bgColor = isLightGraphPaper ? "#F3F7FC" : "#141413";
  const inkPrimary = isLightGraphPaper ? "#0A1628" : "#FFFFFF";
  const inkSecondary = isLightGraphPaper ? "#334155" : "#D6D3D1";
  const cardBg = isLightGraphPaper ? "#FFFFFF" : "#1F1E1C";
  const accentColor = isLightGraphPaper ? "#0284C7" : MINIMAL_HIGHLIGHTER;
  const accentInk = isLightGraphPaper ? "#FFFFFF" : "#141413";
  const cardBorder = isLightGraphPaper ? "#0A1628" : "#FFE14D";

  return (
    <AbsoluteFill
      style={{
        backgroundColor: bgColor,
        overflow: "hidden",
      }}
    >
      {/* Light architectural graph-paper grid for t01 pattern-interrupt */}
      {isLightGraphPaper ? (
        <div
          style={{
            position: "absolute",
            inset: 0,
            backgroundImage:
              "linear-gradient(to right, rgba(2, 132, 199, 0.14) 1px, transparent 1px), linear-gradient(to bottom, rgba(2, 132, 199, 0.14) 1px, transparent 1px), linear-gradient(to right, rgba(2, 132, 199, 0.28) 1px, transparent 1px), linear-gradient(to bottom, rgba(2, 132, 199, 0.28) 1px, transparent 1px)",
            backgroundSize: "40px 40px, 40px 40px, 160px 160px, 160px 160px",
          }}
        />
      ) : null}

      <SafeFrame padding={16} style={{ justifyContent: "center", gap: 28 }}>
        <div
          style={{
            backgroundColor: cardBg,
            border: `3px solid ${cardBorder}`,
            borderRadius: 22,
            boxShadow: isLightGraphPaper
              ? "10px 10px 0px rgba(10, 22, 40, 0.18)"
              : "10px 10px 0px #FFE14D",
            padding: "36px 32px",
            display: "flex",
            flexDirection: "column",
            gap: 20,
            opacity: interpolate(enter, [0, 1], [0, 1]),
            scale: String(interpolate(enter, [0, 1], [0.94, 1])),
          }}
        >
          <div
            style={{
              alignSelf: "flex-start",
              backgroundColor: accentColor,
              color: accentInk,
              fontFamily: kit.tokens.monoFont,
              fontSize: 22,
              fontWeight: 700,
              letterSpacing: "0.08em",
              padding: "8px 18px",
              borderRadius: 10,
            }}
          >
            {copy.eyebrow}
          </div>

          <div
            style={{
              fontFamily: kit.tokens.displayFont,
              fontSize: 52,
              fontWeight: 800,
              lineHeight: 1.12,
              letterSpacing: "-0.02em",
              color: inkPrimary,
            }}
          >
            Deadlift tip: wear{" "}
            <span
              style={{
                backgroundColor: isLightGraphPaper
                  ? "rgba(2, 132, 199, 0.16)"
                  : MINIMAL_HIGHLIGHTER,
                color: isLightGraphPaper ? "#0369A1" : "#141413",
                padding: "2px 10px",
                borderRadius: 8,
              }}
            >
              {copy.highlightWord}
            </span>{" "}
            so it doesn&apos;t pinch hips.
          </div>

          <div
            style={{
              fontFamily: kit.tokens.monoFont,
              fontSize: 21,
              color: inkSecondary,
              letterSpacing: "0.04em",
            }}
          >
            CLEAR HIP CREASE AT BOTTOM POSITION · KEEP FULL 360° BRACE
          </div>
        </div>

        {/* 10MM vs 13MM comparison cards */}
        <div style={{ display: "flex", flexDirection: "row", gap: 18 }}>
          <div
            style={{
              flex: 1,
              backgroundColor: cardBg,
              border: `2.5px solid #DC2626`,
              borderRadius: 18,
              padding: "24px 22px",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: "50%",
                  backgroundColor: "#DC2626",
                  display: "inline-block",
                }}
              />
              <span
                style={{
                  fontFamily: kit.tokens.monoFont,
                  fontSize: 20,
                  fontWeight: 700,
                  color: "#DC2626",
                }}
              >
                OPTION A
              </span>
            </div>
            <div
              style={{
                fontFamily: kit.tokens.displayFont,
                fontSize: 32,
                fontWeight: 800,
                color: inkPrimary,
                lineHeight: 1.15,
              }}
            >
              {copy.option10Title}
            </div>
            <div
              style={{
                fontFamily: kit.tokens.bodyFont,
                fontSize: 22,
                color: inkSecondary,
                lineHeight: 1.3,
              }}
            >
              {copy.option10Detail}
            </div>
          </div>

          <div
            style={{
              flex: 1,
              backgroundColor: cardBg,
              border: `2.5px solid ${accentColor}`,
              borderRadius: 18,
              padding: "24px 22px",
              display: "flex",
              flexDirection: "column",
              gap: 10,
            }}
          >
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <span
                style={{
                  width: 16,
                  height: 16,
                  borderRadius: "50%",
                  backgroundColor: "#64748B",
                  display: "inline-block",
                }}
              />
              <span
                style={{
                  fontFamily: kit.tokens.monoFont,
                  fontSize: 20,
                  fontWeight: 700,
                  color: isLightGraphPaper ? "#0284C7" : MINIMAL_HIGHLIGHTER,
                }}
              >
                OPTION B
              </span>
            </div>
            <div
              style={{
                fontFamily: kit.tokens.displayFont,
                fontSize: 32,
                fontWeight: 800,
                color: inkPrimary,
                lineHeight: 1.15,
              }}
            >
              {copy.option13Title}
            </div>
            <div
              style={{
                fontFamily: kit.tokens.bodyFont,
                fontSize: 22,
                color: inkSecondary,
                lineHeight: 1.3,
              }}
            >
              {copy.option13Detail}
            </div>
          </div>
        </div>
      </SafeFrame>
    </AbsoluteFill>
  );
};

/* ============================================================================
 * BEAT 6 (4.0s net / 252f seq) — Real Product Reveal (10mm -> 13mm)
 * Strictly objectFit="contain" for zero product cutout distortion.
 * ========================================================================== */
export const Beat6ProductScene: React.FC<AtlasSceneProps> = ({ kit, mode }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { Backdrop, HeadlineCard } = kit.components;
  const copy = ATLAS_COPY.beat6Product;
  const slotTheme = toMediaSlotTheme(kit);

  const is13mm = frame >= 126;
  const activeSwatch = is13mm ? "#64748B" : "#DC2626";
  const activeBadge = is13mm ? copy.variant13Badge : copy.variant10Badge;
  const activeSub = is13mm ? copy.variant13Sub : copy.variant10Sub;

  const swapPop = spring({
    frame: is13mm ? frame - 126 : frame,
    fps,
    config: { damping: 16, stiffness: 180 },
  });

  return (
    <AbsoluteFill>
      <Backdrop variant="proof" />
      <SafeFrame padding={16} style={{ justifyContent: "space-between", gap: 18 }}>
        <HeadlineCard
          eyebrow={copy.eyebrow}
          headline={copy.headline}
          highlightWord={copy.highlightWord}
        />

        {/* Real Product Cutout Stage (objectFit: contain strictly enforced) */}
        <div
          style={{
            position: "relative",
            width: "100%",
            height: 560,
            backgroundColor: kit.tokens.surface,
            border:
              mode === "minimal"
                ? `3px solid ${kit.tokens.border}`
                : `2px solid ${kit.tokens.border}`,
            borderRadius: kit.tokens.radius,
            boxShadow: mode === "minimal" ? "8px 8px 0px #141413" : undefined,
            padding: "20px 22px",
            boxSizing: "border-box",
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          {/* Active Thickness / Interior Swatch Header */}
          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              gap: 12,
            }}
          >
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: 12,
                backgroundColor: activeSwatch,
                color: "#FFFFFF",
                fontFamily: kit.tokens.monoFont,
                fontSize: 22,
                fontWeight: 700,
                padding: "8px 18px",
                borderRadius: 999,
              }}
            >
              {activeBadge}
            </div>
            <span
              style={{
                fontFamily: kit.tokens.monoFont,
                fontSize: 18,
                color: kit.tokens.textSecondary,
              }}
            >
              {is13mm ? "02 / 02" : "01 / 02"}
            </span>
          </div>

          {/* Product cutout (zero distortion + studio spotlight halo for dark leather contrast) */}
          <div
            style={{
              flex: 1,
              margin: "12px 0",
              borderRadius: 16,
              background:
                mode === "blueprint"
                  ? "radial-gradient(ellipse at 50% 52%, rgba(248, 250, 252, 0.24) 0%, rgba(56, 189, 248, 0.14) 44%, rgba(7, 16, 31, 0) 76%)"
                  : "radial-gradient(ellipse at 50% 55%, rgba(239, 233, 221, 0.85) 0%, rgba(255, 255, 255, 0) 75%)",
              padding: 12,
              boxSizing: "border-box",
              opacity: interpolate(swapPop, [0, 1], [0.25, 1]),
              scale: String(interpolate(swapPop, [0, 1], [0.94, 1])),
            }}
          >
            <MediaStage
              theme={{
                ...slotTheme,
                surface: "transparent",
              }}
              objectFit="contain"
              spec={
                is13mm
                  ? {
                      assetPath: ATLAS_ASSETS.belt13mmBlack,
                      kind: "image",
                      slotLabel: "13MM ALL-BLACK / SLATE SUEDE",
                      hint: "Transparent PNG cutout (objectFit: contain)",
                      scaleRange: [0.98, 1.03],
                    }
                  : {
                      assetPath: ATLAS_ASSETS.belt10mmRed,
                      kind: "image",
                      slotLabel: "10MM BLACK / CRIMSON SUEDE",
                      hint: "Transparent PNG cutout (objectFit: contain)",
                      scaleRange: [0.98, 1.03],
                    }
              }
            />
          </div>

          <div
            style={{
              fontFamily: kit.tokens.bodyFont,
              fontSize: 22,
              fontWeight: 600,
              color: kit.tokens.textSecondary,
              textAlign: "center",
            }}
          >
            {activeSub}
          </div>
        </div>

        {/* 3 Staggered Spec Callouts */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 12,
          }}
        >
          {copy.specCallouts.map((specText, idx) => {
            const chipPop = spring({
              frame: Math.max(0, frame - (10 + idx * 12)),
              fps,
              config: { damping: 16, stiffness: 180 },
            });
            return (
              <div
                key={specText}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  backgroundColor:
                    idx === 2 && mode === "minimal"
                      ? MINIMAL_HIGHLIGHTER
                      : kit.tokens.surfaceAlt,
                  border:
                    mode === "minimal"
                      ? `2.5px solid ${kit.tokens.border}`
                      : `1.5px solid ${idx === 2 ? kit.tokens.accent : kit.tokens.border}`,
                  borderRadius: 14,
                  padding: "14px 22px",
                  opacity: interpolate(chipPop, [0, 1], [0, 1]),
                  translate: `${interpolate(chipPop, [0, 1], [24, 0])}px 0px`,
                }}
              >
                <span
                  style={{
                    fontFamily: kit.tokens.monoFont,
                    fontSize: 22,
                    fontWeight: 700,
                    color:
                      idx === 2 && mode === "minimal"
                        ? "#141413"
                        : kit.tokens.textPrimary,
                    letterSpacing: "0.05em",
                  }}
                >
                  {specText}
                </span>
                <span
                  style={{
                    fontFamily: kit.tokens.monoFont,
                    fontSize: 20,
                    fontWeight: 700,
                    color: kit.tokens.accent,
                  }}
                >
                  ✓
                </span>
              </div>
            );
          })}
        </div>
      </SafeFrame>
    </AbsoluteFill>
  );
};

/* ============================================================================
 * BEAT 7 (2.5s net / 150f seq) — End Card & Loopable CTA
 * Pairs belt duo cutout + gear-bag.png with zero distortion & safe-zone CTA pill.
 * ========================================================================== */
export const Beat7CtaScene: React.FC<AtlasSceneProps> = ({ kit, mode }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const { Backdrop } = kit.components;
  const copy = ATLAS_COPY.beat7Cta;
  const slotTheme = toMediaSlotTheme(kit);

  const enter = spring({
    frame,
    fps,
    config: { damping: 16, stiffness: 165 },
  });

  const pillPulse = 1 + Math.sin((frame / fps) * Math.PI * 2.5) * 0.02;
  const spotlightBg =
    mode === "blueprint"
      ? "radial-gradient(ellipse at 50% 52%, rgba(248, 250, 252, 0.24) 0%, rgba(56, 189, 248, 0.12) 48%, rgba(14, 28, 54, 0.92) 86%)"
      : "#FFFFFF";

  return (
    <AbsoluteFill>
      <Backdrop variant="cta" />
      <SafeFrame padding={16} style={{ justifyContent: "space-between", gap: 16 }}>
        {/* Product Title Header */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 6,
            opacity: interpolate(enter, [0, 1], [0, 1]),
          }}
        >
          <span
            style={{
              fontFamily: kit.tokens.monoFont,
              fontSize: 21,
              fontWeight: 700,
              color: kit.tokens.accent,
              letterSpacing: "0.1em",
            }}
          >
            {copy.eyebrow}
          </span>
          <div
            style={{
              fontFamily: kit.tokens.displayFont,
              fontSize: 54,
              fontWeight: 800,
              lineHeight: 1.06,
              letterSpacing: "-0.025em",
              color: kit.tokens.textPrimary,
            }}
          >
            {copy.headline}
          </div>
        </div>

        {/* Aspect-matched stacked wide product pairing (belt duo + free gear bag) */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 14,
            height: 486,
          }}
        >
          <div
            style={{
              height: 226,
              background: spotlightBg,
              border:
                mode === "minimal"
                  ? `3px solid ${kit.tokens.border}`
                  : `1.5px solid ${kit.tokens.border}`,
              borderRadius: kit.tokens.radius,
              boxShadow: mode === "minimal" ? "6px 6px 0px #141413" : undefined,
              padding: "12px 18px",
              boxSizing: "border-box",
            }}
          >
            <MediaStage
              theme={{ ...slotTheme, surface: "transparent" }}
              objectFit="contain"
              spec={{
                assetPath: ATLAS_ASSETS.beltDuoHero,
                kind: "image",
                slotLabel: "ATLAS LEVER BELT (10MM & 13MM)",
                hint: "10mm Crimson Suede & 13mm Slate Suede",
                scaleRange: [0.98, 1.03],
              }}
            />
          </div>

          <div
            style={{
              height: 246,
              background: spotlightBg,
              border:
                mode === "minimal"
                  ? `3px solid ${kit.tokens.border}`
                  : `1.5px solid ${kit.tokens.accent}`,
              borderRadius: kit.tokens.radius,
              boxShadow: mode === "minimal" ? "6px 6px 0px #141413" : undefined,
              padding: "12px 18px",
              boxSizing: "border-box",
            }}
          >
            <MediaStage
              theme={{ ...slotTheme, surface: "transparent" }}
              objectFit="contain"
              spec={{
                assetPath: ATLAS_ASSETS.gearBag,
                kind: "image",
                slotLabel: "FREE GEAR BAG INCLUDED",
                hint: "Atlas Originals Premium Gear Bag included",
                scaleRange: [0.98, 1.04],
              }}
            />
          </div>
        </div>

        {/* Compliance & Bonus Badges */}
        <div
          style={{
            display: "flex",
            flexWrap: "wrap",
            gap: 10,
            justifyContent: "center",
          }}
        >
          {copy.badges.map((badge, idx) => (
            <div
              key={badge}
              style={{
                backgroundColor:
                  idx === 2
                    ? mode === "minimal"
                      ? MINIMAL_HIGHLIGHTER
                      : kit.tokens.accent
                    : kit.tokens.surfaceAlt,
                color:
                  idx === 2
                    ? mode === "minimal"
                      ? "#141413"
                      : kit.tokens.accentContrast
                    : kit.tokens.textPrimary,
                border:
                  mode === "minimal"
                    ? `2px solid ${kit.tokens.border}`
                    : `1.5px solid ${kit.tokens.border}`,
                fontFamily: kit.tokens.monoFont,
                fontSize: 19,
                fontWeight: 700,
                padding: "10px 16px",
                borderRadius: 999,
              }}
            >
              {badge}
            </div>
          ))}
        </div>

        {/* Loopable End CTA Card */}
        <div
          style={{
            backgroundColor:
              mode === "minimal" ? kit.tokens.surface : kit.tokens.surfaceAlt,
            border:
              mode === "minimal"
                ? `3px solid ${kit.tokens.border}`
                : `2px solid ${kit.tokens.accent}`,
            boxShadow: mode === "minimal" ? "8px 8px 0px #141413" : undefined,
            borderRadius: 20,
            padding: "22px 24px",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            textAlign: "center",
            gap: 10,
          }}
        >
          <div
            style={{
              backgroundColor:
                mode === "minimal" ? kit.tokens.textPrimary : kit.tokens.accent,
              color:
                mode === "minimal" ? kit.tokens.surface : kit.tokens.accentContrast,
              fontFamily: kit.tokens.displayFont,
              fontSize: 28,
              fontWeight: 800,
              padding: "16px 26px",
              borderRadius: 999,
              scale: String(pillPulse),
            }}
          >
            {copy.ctaPill}
          </div>
          <div
            style={{
              fontFamily: kit.tokens.bodyFont,
              fontSize: 21,
              fontWeight: 500,
              color: kit.tokens.textSecondary,
            }}
          >
            {copy.subNote}
          </div>
        </div>
      </SafeFrame>
    </AbsoluteFill>
  );
};
