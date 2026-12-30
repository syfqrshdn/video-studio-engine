import type React from "react";
import {
  Easing,
  Img,
  OffthreadVideo,
  getStaticFiles,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import type { MediaSlotSpec, MediaSlotTheme } from "./types";

const DEFAULT_NEUTRAL_THEME: MediaSlotTheme = {
  surface: "rgba(128, 128, 128, 0.14)",
  border: "rgba(128, 128, 128, 0.45)",
  textPrimary: "currentColor",
  textSecondary: "currentColor",
  accent: "currentColor",
  fontFamily: "system-ui, -apple-system, sans-serif",
  monoFontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
  borderRadius: 20,
};

const isRemoteUrl = (src: string): boolean => {
  return /^https?:\/\//i.test(src);
};

const normalizePublicPath = (p: string): string => {
  return p.replace(/^\/+/, "");
};

/**
 * Checks synchronously whether a relative asset exists in public/ via Remotion's
 * static file manifest so missing product assets degrade cleanly to a slot card.
 */
export const hasPublicAsset = (assetPath?: string): boolean => {
  if (!assetPath) {
    return false;
  }
  if (isRemoteUrl(assetPath)) {
    return true;
  }
  const files = getStaticFiles();
  if (!Array.isArray(files) || files.length === 0) {
    return false;
  }
  const target = normalizePublicPath(assetPath);
  return files.some((f) => normalizePublicPath(f.name) === target);
};

export type MediaStageProps = {
  readonly spec: MediaSlotSpec;
  readonly theme?: MediaSlotTheme;
  readonly width?: number | string;
  readonly height?: number | string;
  /**
   * Preserves real product aspect ratios strictly (`contain` default).
   * Only use `cover` for full-bleed ambient b-roll, never for product cutouts.
   */
  readonly objectFit?: "contain" | "cover";
  readonly style?: React.CSSProperties;
};

/**
 * UI-agnostic media presenter with frame-driven pan/zoom framing and a graceful
 * missing-asset labeled slot so trials render cleanly even before raw assets land.
 */
export const MediaStage: React.FC<MediaStageProps> = ({
  spec,
  theme = DEFAULT_NEUTRAL_THEME,
  width = "100%",
  height = "100%",
  objectFit = "contain",
  style,
}) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const endFrame = Math.max(1, durationInFrames - 1);

  const [scaleStart, scaleEnd] = spec.scaleRange ?? [1, 1.05];
  const [panXStart, panXEnd] = spec.panX ?? [0, 0];
  const [panYStart, panYEnd] = spec.panY ?? [0, 0];

  const assetExists = hasPublicAsset(spec.assetPath);
  const resolvedSrc =
    assetExists && spec.assetPath
      ? isRemoteUrl(spec.assetPath)
        ? spec.assetPath
        : staticFile(normalizePublicPath(spec.assetPath))
      : null;

  const mediaStyle: React.CSSProperties = {
    width: "100%",
    height: "100%",
    objectFit,
    scale: String(
      interpolate(frame, [0, endFrame], [scaleStart, scaleEnd], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
        easing: Easing.bezier(0.25, 0.1, 0.25, 1),
      }),
    ),
    translate: `${interpolate(frame, [0, endFrame], [panXStart, panXEnd], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    })}px ${interpolate(frame, [0, endFrame], [panYStart, panYEnd], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    })}px`,
  };

  return (
    <div
      style={{
        position: "relative",
        width,
        height,
        borderRadius: theme.borderRadius ?? 20,
        overflow: "hidden",
        boxSizing: "border-box",
        ...style,
      }}
    >
      {resolvedSrc ? (
        spec.kind === "video" ? (
          <OffthreadVideo src={resolvedSrc} style={mediaStyle} muted />
        ) : (
          <Img src={resolvedSrc} style={mediaStyle} />
        )
      ) : (
        <div
          style={{
            width: "100%",
            height: "100%",
            backgroundColor: theme.surface,
            border: `2px dashed ${theme.border}`,
            borderRadius: theme.borderRadius ?? 20,
            boxSizing: "border-box",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            padding: 28,
            gap: 14,
            textAlign: "center",
          }}
        >
          {/* Minimal neutral product-silhouette wireframe (aspect-safe) */}
          <div
            style={{
              width: 96,
              height: 96,
              borderRadius: 18,
              border: `2px solid ${theme.accent}`,
              display: "flex",
              alignItems: "center",
              justifyContent: "center",
              scale: String(
                interpolate(frame, [0, endFrame], [0.96, 1.03], {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                }),
              ),
            }}
          >
            <svg width="46" height="46" viewBox="0 0 46 46" fill="none">
              <rect
                x="6"
                y="9"
                width="34"
                height="28"
                rx="5"
                stroke={theme.accent}
                strokeWidth="2.5"
              />
              <circle cx="17" cy="19" r="3.5" fill={theme.accent} />
              <path
                d="M9 32L18 23L25 29L31 23L37 30"
                stroke={theme.accent}
                strokeWidth="2.5"
                strokeLinecap="round"
                strokeLinejoin="round"
              />
            </svg>
          </div>

          <div
            style={{
              fontFamily: theme.fontFamily,
              fontSize: 28,
              fontWeight: 700,
              color: theme.textPrimary,
              lineHeight: 1.2,
            }}
          >
            {spec.slotLabel}
          </div>

          <div
            style={{
              fontFamily: theme.monoFontFamily,
              fontSize: 18,
              color: theme.accent,
              opacity: 0.9,
              maxWidth: "92%",
              wordBreak: "break-all",
            }}
          >
            {spec.assetPath ? `public/${normalizePublicPath(spec.assetPath)}` : "ASSET SLOT"}
          </div>

          {spec.hint ? (
            <div
              style={{
                fontFamily: theme.fontFamily,
                fontSize: 20,
                color: theme.textSecondary,
                opacity: 0.85,
                maxWidth: "88%",
                lineHeight: 1.35,
              }}
            >
              {spec.hint}
            </div>
          ) : null}
        </div>
      )}
    </div>
  );
};
