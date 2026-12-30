import type React from "react";
import { AbsoluteFill, useCurrentFrame, useVideoConfig } from "remotion";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  TIKTOK_SAFE_ZONE,
} from "./safeZones";

export type SafeFrameProps = {
  readonly children: React.ReactNode;
  readonly padding?: number;
  readonly style?: React.CSSProperties;
};

/**
 * Theme-free layout anchor locking child UI inside the exact TikTok safe box
 * (x: 60..907, y: 270..1498 -> 847x1228).
 */
export const SafeFrame: React.FC<SafeFrameProps> = ({
  children,
  padding = 0,
  style,
}) => {
  return (
    <div
      style={{
        position: "absolute",
        left: TIKTOK_SAFE_ZONE.left,
        top: TIKTOK_SAFE_ZONE.top,
        width: TIKTOK_SAFE_ZONE.width,
        height: TIKTOK_SAFE_ZONE.height,
        padding,
        boxSizing: "border-box",
        overflow: "hidden",
        display: "flex",
        flexDirection: "column",
        ...style,
      }}
    >
      {children}
    </div>
  );
};

export type SafeZoneGuideProps = {
  readonly visible: boolean;
};

const DANGER_FILL = "rgba(239, 68, 68, 0.34)";
const SAFE_STROKE = "#22C55E";
const LABEL_FONT = "ui-monospace, SFMono-Regular, Menlo, monospace";

/**
 * Topmost QA overlay enabled exclusively during 6-frame audit sheet renders
 * (`showSafeZones: true`). Always disabled (`false`) for clean MP4 output.
 */
export const SafeZoneGuide: React.FC<SafeZoneGuideProps> = ({ visible }) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  if (!visible) {
    return null;
  }

  const seconds = (frame / fps).toFixed(2);
  const frameBadge = `FRAME ${String(frame).padStart(3, "0")} / ${durationInFrames}  ·  ${seconds}s`;

  return (
    <AbsoluteFill
      style={{
        pointerEvents: "none",
        zIndex: 9999,
      }}
    >
      {/* Top unsafe bar (0..270) */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: 0,
          width: CANVAS_WIDTH,
          height: TIKTOK_SAFE_ZONE.top,
          backgroundColor: DANGER_FILL,
          borderBottom: `3px dashed ${SAFE_STROKE}`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "space-between",
          padding: "36px 24px 16px",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            backgroundColor: "rgba(9, 13, 22, 0.92)",
            color: "#F8FAFC",
            border: "2px solid #38BDF8",
            borderRadius: 12,
            padding: "10px 22px",
            fontFamily: LABEL_FONT,
            fontSize: 28,
            fontWeight: 700,
            letterSpacing: "0.04em",
          }}
        >
          {frameBadge}
        </div>
        <div
          style={{
            color: "#FFFFFF",
            fontFamily: LABEL_FONT,
            fontSize: 22,
            fontWeight: 700,
            textShadow: "0 2px 6px rgba(0,0,0,0.8)",
          }}
        >
          TOP UNSAFE ZONE (y &lt; {TIKTOK_SAFE_ZONE.top}px · TikTok Tabs)
        </div>
      </div>

      {/* Bottom unsafe bar (1498..1920) */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: TIKTOK_SAFE_ZONE.bottom,
          width: CANVAS_WIDTH,
          height: TIKTOK_SAFE_ZONE.bottomUnsafeHeight,
          backgroundColor: DANGER_FILL,
          borderTop: `3px dashed ${SAFE_STROKE}`,
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          gap: 10,
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            color: "#FFFFFF",
            fontFamily: LABEL_FONT,
            fontSize: 24,
            fontWeight: 700,
            textShadow: "0 2px 6px rgba(0,0,0,0.8)",
          }}
        >
          BOTTOM UNSAFE ZONE (y &gt; {TIKTOK_SAFE_ZONE.bottom}px)
        </div>
        <div
          style={{
            color: "#FCA5A5",
            fontFamily: LABEL_FONT,
            fontSize: 20,
            fontWeight: 600,
            textShadow: "0 2px 6px rgba(0,0,0,0.8)",
          }}
        >
          Captions · Audio Ticker · TikTok Shop Yellow Basket
        </div>
      </div>

      {/* Left unsafe margin (0..60) */}
      <div
        style={{
          position: "absolute",
          left: 0,
          top: TIKTOK_SAFE_ZONE.top,
          width: TIKTOK_SAFE_ZONE.left,
          height: TIKTOK_SAFE_ZONE.height,
          backgroundColor: DANGER_FILL,
          borderRight: `3px dashed ${SAFE_STROKE}`,
          boxSizing: "border-box",
        }}
      />

      {/* Right unsafe rail (907..1080) */}
      <div
        style={{
          position: "absolute",
          left: TIKTOK_SAFE_ZONE.right,
          top: TIKTOK_SAFE_ZONE.top,
          width: TIKTOK_SAFE_ZONE.rightUnsafeWidth,
          height: TIKTOK_SAFE_ZONE.height,
          backgroundColor: DANGER_FILL,
          borderLeft: `3px dashed ${SAFE_STROKE}`,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          boxSizing: "border-box",
        }}
      >
        <div
          style={{
            writingMode: "vertical-rl",
            color: "#FFFFFF",
            fontFamily: LABEL_FONT,
            fontSize: 20,
            fontWeight: 700,
            letterSpacing: "0.08em",
            textShadow: "0 2px 6px rgba(0,0,0,0.8)",
          }}
        >
          RIGHT RAIL (x &gt; {TIKTOK_SAFE_ZONE.right}px · LIKE / SHARE)
        </div>
      </div>

      {/* Safe rectangle inner outline & dimension badge */}
      <div
        style={{
          position: "absolute",
          left: TIKTOK_SAFE_ZONE.left,
          top: TIKTOK_SAFE_ZONE.top,
          width: TIKTOK_SAFE_ZONE.width,
          height: TIKTOK_SAFE_ZONE.height,
          border: `3px solid ${SAFE_STROKE}`,
          boxSizing: "border-box",
        }}
      >
        {/* Subtle center crosshairs for visual balance audit */}
        <div
          style={{
            position: "absolute",
            left: "50%",
            top: 0,
            bottom: 0,
            width: 1,
            backgroundColor: "rgba(34, 197, 94, 0.35)",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: "50%",
            left: 0,
            right: 0,
            height: 1,
            backgroundColor: "rgba(34, 197, 94, 0.35)",
          }}
        />
        <div
          style={{
            position: "absolute",
            top: 10,
            right: 10,
            backgroundColor: "rgba(9, 13, 22, 0.85)",
            color: SAFE_STROKE,
            padding: "4px 10px",
            borderRadius: 6,
            fontFamily: LABEL_FONT,
            fontSize: 18,
            fontWeight: 700,
          }}
        >
          SAFE {TIKTOK_SAFE_ZONE.width}×{TIKTOK_SAFE_ZONE.height}
        </div>
      </div>

      {/* Outer canvas border */}
      <div
        style={{
          position: "absolute",
          inset: 0,
          width: CANVAS_WIDTH,
          height: CANVAS_HEIGHT,
          border: "2px solid rgba(255,255,255,0.25)",
          boxSizing: "border-box",
        }}
      />
    </AbsoluteFill>
  );
};
