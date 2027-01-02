import type React from "react";
import {
  AbsoluteFill,
  Img,
  OffthreadVideo,
  interpolate,
  useCurrentFrame,
} from "remotion";
import { COMMERCIAL_STUDIO_BACKDROP_GRADIENT } from "../3d/glbMath";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "../presets/safeZones";
import type { ResolvedCinemaFx, SlideConfig } from "../schema/projectSchema";
import type { ResolvedTheme } from "../themes/themes";

export type DepthStageProps = {
  readonly slide: SlideConfig;
  readonly theme: ResolvedTheme;
  readonly fx: ResolvedCinemaFx;
  readonly imageUrl?: string;
  readonly videoUrl?: string;
  readonly cutoutUrl?: string;
  readonly depthText?: string;
  readonly slideDurationInFrames: number;
};

/**
 * 100% Pixel-Exact 9:16 Depth Compositor.
 *
 * Layer stack (back -> front):
 *   1. Centered OffthreadVideo clip (when slide.video is set), untouched lossless 9:16 source plate,
 *      or commercial dark-slate studio backdrop with grounded contact shadow
 *   2. Subtle theme blueprint grid + vignette atmosphere
 *   3. Z-space kinetic depth_text + diagonal studio light sweep (strictly BEHIND foreground cutout)
 *   4. Extracted BiRefNet foreground product cutout with subtle parallax drift (zero texture warping)
 */
export const DepthStage: React.FC<DepthStageProps> = ({
  slide,
  theme,
  fx,
  imageUrl,
  videoUrl,
  cutoutUrl,
  depthText,
  slideDurationInFrames,
}) => {
  const frame = useCurrentFrame();
  const progress = interpolate(
    frame,
    [0, Math.max(1, slideDurationInFrames - 1)],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  const cfg = slide.depth_config;
  const hasVideo = Boolean(videoUrl);
  const hasCutout = !hasVideo && Boolean(slide.depth_layer && cutoutUrl);
  const parallaxPx = cfg.parallax_strength * 18;
  const bgShiftX = interpolate(progress, [0, 1], [-parallaxPx * 0.45, parallaxPx * 0.45]);
  const textShiftX = interpolate(progress, [0, 1], [parallaxPx * 1.4, -parallaxPx * 1.4]);
  const fgShiftX = hasCutout
    ? interpolate(progress, [0, 1], [parallaxPx * 0.5, -parallaxPx * 0.5])
    : 0;
  const fgShiftY = hasCutout
    ? interpolate(progress, [0, 1], [parallaxPx * 0.25, -parallaxPx * 0.25])
    : 0;

  const sweepPosition = interpolate(progress, [0, 1], [-55, 155]);
  const studioBackdrop =
    theme.id === "clean_light"
      ? `radial-gradient(circle at 50% 42%, ${theme.surface_color} 0%, ${theme.bg_color} 78%)`
      : COMMERCIAL_STUDIO_BACKDROP_GRADIENT;

  return (
    <AbsoluteFill style={{ backgroundColor: theme.bg_color, overflow: "hidden" }}>
      {/* Layer 1: Hybrid Video Clip, untouched 9:16 source plate, or commercial dark-slate studio stage */}
      {videoUrl ? (
        <AbsoluteFill
          style={{
            background: studioBackdrop,
            justifyContent: "center",
            alignItems: "center",
          }}
        >
          <OffthreadVideo
            src={videoUrl}
            muted
            style={{
              width: CANVAS_WIDTH,
              height: CANVAS_HEIGHT,
              objectFit: "cover",
            }}
          />
        </AbsoluteFill>
      ) : slide.auto_studio && hasCutout ? (
        <AbsoluteFill style={{ background: studioBackdrop }}>
          {/* Grounded studio contact shadow ellipse so dark/matte cutouts never float */}
          <div
            style={{
              position: "absolute",
              left: "50%",
              top: "68%",
              width: 720,
              height: 150,
              transform: "translate(-50%, -50%)",
              borderRadius: "50%",
              background:
                "radial-gradient(ellipse at center, rgba(2, 4, 8, 0.72) 0%, rgba(2, 4, 8, 0.28) 48%, rgba(2, 4, 8, 0) 76%)",
              pointerEvents: "none",
            }}
          />
        </AbsoluteFill>
      ) : imageUrl ? (
        <AbsoluteFill
          style={{
            transform: `translate3d(${bgShiftX.toFixed(2)}px, 0px, 0px) scale(1.03)`,
          }}
        >
          <Img
            src={imageUrl}
            style={{
              width: CANVAS_WIDTH,
              height: CANVAS_HEIGHT,
              objectFit: "cover",
            }}
          />
        </AbsoluteFill>
      ) : (
        <AbsoluteFill style={{ background: studioBackdrop }}>
          <div
            style={{
              position: "absolute",
              left: "50%",
              top: "68%",
              width: 720,
              height: 150,
              transform: "translate(-50%, -50%)",
              borderRadius: "50%",
              background:
                "radial-gradient(ellipse at center, rgba(2, 4, 8, 0.62) 0%, rgba(2, 4, 8, 0.22) 50%, rgba(2, 4, 8, 0) 78%)",
              pointerEvents: "none",
            }}
          />
        </AbsoluteFill>
      )}

      {/* Layer 2: Subtle Theme CAD Blueprint Grid (when enabled) & Depth Vignette */}
      {theme.grid_opacity > 0 ? (
        <AbsoluteFill
          style={{
            backgroundImage: `linear-gradient(to right, ${theme.grid_color} 1px, transparent 1px), linear-gradient(to bottom, ${theme.grid_color} 1px, transparent 1px)`,
            backgroundSize: "72px 72px",
            opacity: theme.grid_opacity,
            pointerEvents: "none",
          }}
        />
      ) : null}
      <AbsoluteFill
        style={{
          background: `linear-gradient(180deg, ${theme.vignette_color} 0%, rgba(0,0,0,0) 28%, rgba(0,0,0,0) 64%, ${theme.vignette_color} 100%)`,
          pointerEvents: "none",
        }}
      />

      {/* Layer 3: Z-space giant kinetic depth text (strictly BEHIND cutout when depth_layer=true) */}
      {depthText?.trim() ? (
        <AbsoluteFill
          style={{
            justifyContent: "center",
            alignItems: "center",
            pointerEvents: "none",
            transform: `translate3d(${textShiftX.toFixed(2)}px, -110px, 0px)`,
          }}
        >
          <div
            style={{
              fontFamily: theme.font_display,
              fontSize: 196,
              fontWeight: 900,
              letterSpacing: "-0.04em",
              lineHeight: 0.9,
              textTransform: "uppercase",
              textAlign: "center",
              color: theme.accent_color,
              opacity: cfg.depth_text_opacity,
              whiteSpace: "nowrap",
              userSelect: "none",
            }}
          >
            {depthText}
          </div>
        </AbsoluteFill>
      ) : null}

      {/* Layer 3b: Subtle procedural studio light sweep behind the foreground cutout */}
      {fx.light_sweep ? (
        <AbsoluteFill style={{ pointerEvents: "none", overflow: "hidden" }}>
          <div
            style={{
              position: "absolute",
              top: "-30%",
              bottom: "-30%",
              left: `${sweepPosition.toFixed(2)}%`,
              width: 260,
              transform: `rotate(${cfg.light_sweep_angle}deg)`,
              background: `linear-gradient(90deg, transparent 0%, ${theme.light_sweep_color} 50%, transparent 100%)`,
            }}
          />
        </AbsoluteFill>
      ) : null}

      {/* Layer 4: Razor-sharp BiRefNet foreground product cutout composited ON TOP */}
      {hasCutout && cutoutUrl ? (
        <AbsoluteFill
          style={{
            transform: `translate3d(${fgShiftX.toFixed(2)}px, ${fgShiftY.toFixed(2)}px, 0px) scale(1.03)`,
            filter: "drop-shadow(0px 24px 36px rgba(0, 0, 0, 0.42))",
            pointerEvents: "none",
          }}
        >
          <Img
            src={cutoutUrl}
            style={{
              width: CANVAS_WIDTH,
              height: CANVAS_HEIGHT,
              objectFit: "cover",
            }}
          />
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};
