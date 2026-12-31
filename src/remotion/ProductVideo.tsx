import type React from "react";
import {
  AbsoluteFill,
  Audio,
  Sequence,
  interpolate,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { CANVAS_HEIGHT, CANVAS_WIDTH } from "../presets/safeZones";
import {
  resolveSlideCinemaFx,
  type ProjectConfig,
  type SlideConfig,
  type VariantKey,
} from "../schema/projectSchema";
import { resolveTheme, type ResolvedTheme } from "../themes/themes";
import { CinemaFX } from "./CinemaFX";
import { DepthStage } from "./DepthStage";
import { SafeZoneOverlay } from "./SafeZoneOverlay";
import { CalloutPointersSlide } from "./layouts/CalloutPointersSlide";
import { ComparisonSplitSlide } from "./layouts/ComparisonSplitSlide";
import { HeroHookSlide } from "./layouts/HeroHookSlide";
import { OutroSlide } from "./layouts/OutroSlide";
import { SpecPillsSlide } from "./layouts/SpecPillsSlide";

export type ProductVideoProps = {
  readonly project: ProjectConfig;
  readonly variant: VariantKey;
  /** Map of slide.image relative path -> resolved browser/HTTP/data URL */
  readonly assetMap: Record<string, string>;
  /** Optional map of slide.id (or slide.image) -> resolved BiRefNet transparent cutout URL */
  readonly cutoutMap?: Record<string, string>;
  /** Optional synchronized procedural SFX WAV URL (file server URL in CLI, Blob URL in Studio) */
  readonly audioSrc?: string;
  readonly showSafeZones?: boolean;
  readonly showGridZones?: boolean;
};

const SlideView: React.FC<{
  readonly project: ProjectConfig;
  readonly slide: SlideConfig;
  readonly slideIndex: number;
  readonly totalSlides: number;
  readonly variant: VariantKey;
  readonly theme: ResolvedTheme;
  readonly imageUrl?: string;
  readonly cutoutUrl?: string;
  readonly slideDurationInFrames: number;
  readonly loopFadeOpacity?: number;
  readonly overlayOpacity?: number;
}> = ({
  project,
  slide,
  slideIndex,
  totalSlides,
  variant,
  theme,
  imageUrl,
  cutoutUrl,
  slideDurationInFrames,
  loopFadeOpacity = 1,
  overlayOpacity = 1,
}) => {
  const fx = resolveSlideCinemaFx(slide, project.motion_preset);
  const copy = slide.copy[variant];
  const isFirstSlide = slideIndex === 0;
  const isLastSlide = slideIndex === totalSlides - 1;

  const layoutProps = {
    copy,
    theme,
    motionPreset: project.motion_preset,
    isFirstSlide,
    slideDurationInFrames,
  };

  return (
    <AbsoluteFill style={{ opacity: loopFadeOpacity }}>
      <CinemaFX
        fx={fx}
        motionPreset={project.motion_preset}
        sfx={slide.sfx}
        isFirstSlide={isFirstSlide}
        isLastSlide={isLastSlide}
        slideDurationInFrames={slideDurationInFrames}
      >
        <DepthStage
          slide={slide}
          theme={theme}
          fx={fx}
          imageUrl={imageUrl}
          cutoutUrl={cutoutUrl}
          depthText={copy.depth_text}
          slideDurationInFrames={slideDurationInFrames}
        />
      </CinemaFX>

      <AbsoluteFill style={{ pointerEvents: "none", opacity: overlayOpacity }}>
        {slide.layout === "hero_hook" ? (
          <HeroHookSlide {...layoutProps} />
        ) : slide.layout === "callout_pointers" ? (
          <CalloutPointersSlide {...layoutProps} />
        ) : slide.layout === "comparison_split" ? (
          <ComparisonSplitSlide {...layoutProps} />
        ) : slide.layout === "spec_pills" ? (
          <SpecPillsSlide {...layoutProps} />
        ) : (
          <OutroSlide
            {...layoutProps}
            closingStyle={project.closing_style}
            variant={variant}
          />
        )}
      </AbsoluteFill>
    </AbsoluteFill>
  );
};

const SeamlessLoopBridge: React.FC<{
  readonly project: ProjectConfig;
  readonly variant: VariantKey;
  readonly theme: ResolvedTheme;
  readonly assetMap: Record<string, string>;
  readonly cutoutMap: Record<string, string>;
  readonly bridgeFrames: number;
}> = ({ project, variant, theme, assetMap, cutoutMap, bridgeFrames }) => {
  const frame = useCurrentFrame();
  const firstSlide = project.slides[0];
  if (!firstSlide) return null;

  const opacity = interpolate(frame, [0, Math.max(1, bridgeFrames - 1)], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });
  // Hold Slide 1 overlay text until Slide 5 outro text finishes fading out,
  // preventing any double-flash overlap between closing and opening headlines.
  const overlayStart = Math.floor(bridgeFrames * 0.45);
  const overlayOpacity = interpolate(
    frame,
    [overlayStart, Math.max(overlayStart + 1, bridgeFrames - 1)],
    [0, 1],
    {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
    },
  );

  const imgUrl = assetMap[firstSlide.image];
  const cutUrl = cutoutMap[firstSlide.id] ?? cutoutMap[firstSlide.image];

  return (
    <SlideView
      project={project}
      slide={firstSlide}
      slideIndex={0}
      totalSlides={project.slides.length}
      variant={variant}
      theme={theme}
      imageUrl={imgUrl}
      cutoutUrl={cutUrl}
      slideDurationInFrames={bridgeFrames}
      loopFadeOpacity={opacity}
      overlayOpacity={overlayOpacity}
    />
  );
};

/**
 * Shared Master Remotion Composition executed identically by:
 *   1. Headless GitHub Actions renderer (`scripts/render_variant.ts`)
 *   2. iPhone/iPad Web Studio PWA (`@remotion/player`)
 *
 * Logical layout always runs in exact 1080x1920 coordinates scaled uniformly to
 * the active composition width/height (720x1280 draft or 1080x1920 final) so
 * draft previews, Studio playback, and final MP4s match pixel-for-pixel.
 */
export const ProductVideo: React.FC<ProductVideoProps> = ({
  project,
  variant,
  assetMap,
  cutoutMap = {},
  audioSrc,
  showSafeZones = false,
  showGridZones = false,
}) => {
  const { width, fps, durationInFrames } = useVideoConfig();
  const theme = resolveTheme(project.theme, project.theme_overrides);
  const scale = width / CANVAS_WIDTH;

  let frameCursor = 0;
  const scheduled = project.slides.map((slide, index) => {
    const dur = Math.max(1, Math.round(slide.duration_sec * fps));
    const from = frameCursor;
    frameCursor += dur;
    return { slide, index, from, durationInFrames: dur };
  });

  const bridgeFrames = Math.min(Math.round(fps * 0.25), Math.floor(durationInFrames / 6));
  const useLoopBridge =
    project.closing_style === "seamless_loop" &&
    project.slides.length > 1 &&
    bridgeFrames >= 4;

  return (
    <AbsoluteFill style={{ backgroundColor: theme.bg_color, overflow: "hidden" }}>
      <div
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          width: CANVAS_WIDTH,
          height: CANVAS_HEIGHT,
          transformOrigin: "top left",
          transform: `scale(${scale})`,
        }}
      >
        {scheduled.map(({ slide, index, from, durationInFrames: dur }) => (
          <Sequence
            key={slide.id}
            from={from}
            durationInFrames={dur}
            name={`${String(index + 1).padStart(2, "0")}-${slide.id}`}
          >
            <SlideView
              project={project}
              slide={slide}
              slideIndex={index}
              totalSlides={project.slides.length}
              variant={variant}
              theme={theme}
              imageUrl={assetMap[slide.image]}
              cutoutUrl={cutoutMap[slide.id] ?? cutoutMap[slide.image]}
              slideDurationInFrames={dur}
            />
          </Sequence>
        ))}

        {useLoopBridge ? (
          <Sequence
            from={Math.max(0, durationInFrames - bridgeFrames)}
            durationInFrames={bridgeFrames}
            name="seamless-loop-bridge"
          >
            <SeamlessLoopBridge
              project={project}
              variant={variant}
              theme={theme}
              assetMap={assetMap}
              cutoutMap={cutoutMap}
              bridgeFrames={bridgeFrames}
            />
          </Sequence>
        ) : null}

        <SafeZoneOverlay
          showSafeZones={showSafeZones}
          showGridZones={showGridZones}
        />
      </div>

      {audioSrc ? <Audio src={audioSrc} /> : null}
    </AbsoluteFill>
  );
};
