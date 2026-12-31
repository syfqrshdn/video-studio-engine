import type React from "react";
import { loadFont as loadJetBrainsMono } from "@remotion/google-fonts/JetBrainsMono";
import { loadFont as loadPlusJakartaSans } from "@remotion/google-fonts/PlusJakartaSans";
import {
  AbsoluteFill,
  Audio,
  type CalculateMetadataFunction,
  Easing,
  OffthreadVideo,
  Sequence,
  interpolate,
  spring,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import { hasPublicAsset } from "./MediaStage";
import {
  Product3DStage,
  STUDIO_THEMES,
  type StudioThemePreset,
} from "./Product3DStage";
import { SafeFrame, SafeZoneGuide } from "./SafeZoneGuide";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  STUDIO_FPS,
} from "./safeZones";
import {
  UniversalProjectSchema,
  type UniversalBeat,
  type UniversalHighlightZone,
  type UniversalProjectConfig,
  type UniversalVideoProps,
} from "./types";
import {
  WireframeHuman,
  hasHumanAnimation,
  type HumanHighlightZoneId,
} from "./WireframeHuman";

const sans = loadPlusJakartaSans("normal", {
  weights: ["500", "700", "800"],
  subsets: ["latin"],
});

const mono = loadJetBrainsMono("normal", {
  weights: ["600", "700"],
  subsets: ["latin"],
});

/** -18 dB linear gain (~0.126) so BGM stays subtle behind visual hooks & SFX on iPhone speakers. */
const BGM_VOLUME_MINUS_18DB = Math.pow(10, -18 / 20);

const SHARED_BGM_DIR = "shared/audio/bgm";
const SHARED_SFX_DIR = "shared/audio/sfx";

const normalizePath = (p: string): string => p.replace(/^\/+/, "");

const resolveProjectAsset = (slug: string, rawAsset: string): string => {
  const clean = normalizePath(rawAsset);
  if (/^https?:\/\//i.test(clean) || clean.startsWith("projects/") || clean.startsWith("shared/")) {
    return clean;
  }
  return `projects/${slug}/${clean}`;
};

const stripExtension = (filePath: string): string => {
  const lastDot = filePath.lastIndexOf(".");
  const lastSlash = filePath.lastIndexOf("/");
  if (lastDot > lastSlash) {
    return filePath.slice(0, lastDot);
  }
  return filePath;
};

const baseFileName = (filePath: string): string => {
  const idx = filePath.lastIndexOf("/");
  return idx >= 0 ? filePath.slice(idx + 1) : filePath;
};

/**
 * Resolves a beat's 1-to-1 product asset into real `.glb` and/or real `.png`
 * cutout paths. Never falls back to procedural primitive shapes.
 */
const resolveOneToOneAsset = (
  slug: string,
  rawAsset?: string,
): {
  readonly modelPath?: string;
  readonly cutoutPath?: string;
  readonly forceCutoutFallback: boolean;
} => {
  if (!rawAsset) {
    return { forceCutoutFallback: false };
  }

  const resolved = resolveProjectAsset(slug, rawAsset);
  const isGlb = /\.(glb|gltf)$/i.test(resolved);

  if (isGlb) {
    const stem = stripExtension(baseFileName(resolved));
    const cleanPng = `projects/${slug}/product/clean/${stem}.png`;
    const rawPng = `projects/${slug}/product/${stem}.png`;
    const fallbackCutout = hasPublicAsset(cleanPng)
      ? cleanPng
      : hasPublicAsset(rawPng)
        ? rawPng
        : rawPng;

    return {
      modelPath: resolved,
      cutoutPath: fallbackCutout,
      forceCutoutFallback: false,
    };
  }

  // Real .png/.webp/.jpg cutout specified: prefer product/clean/<file> if present
  const fname = baseFileName(resolved);
  const cleanVariant = `projects/${slug}/product/clean/${fname}`;
  const preferredCutout = hasPublicAsset(cleanVariant) ? cleanVariant : resolved;

  return {
    cutoutPath: preferredCutout,
    forceCutoutFallback: true,
  };
};

const mapHighlightZone = (
  zone?: UniversalHighlightZone,
): HumanHighlightZoneId | undefined => {
  if (!zone) return undefined;
  if (zone === "back") return "lower-back";
  return zone;
};

const resolveAudioPath = (file: string, defaultDir: string): string => {
  const clean = normalizePath(file);
  if (/^https?:\/\//i.test(clean) || clean.includes("/")) {
    return clean;
  }
  return `${defaultDir}/${clean}`;
};

/**
 * Dynamically loads `public/projects/<slug>/project.json` at bundle/render time
 * so UniversalProductVideo automatically adapts duration, theme, assets, and beats
 * with zero per-product TypeScript code.
 */
export const calculateUniversalMetadata: CalculateMetadataFunction<
  UniversalVideoProps
> = async ({ props }) => {
  let config: UniversalProjectConfig;

  if (props.projectConfig) {
    config = UniversalProjectSchema.parse(props.projectConfig);
  } else {
    const jsonUrl = staticFile(`projects/${props.projectSlug}/project.json`);
    const response = await fetch(jsonUrl);
    if (!response.ok) {
      throw new Error(
        `Failed to load project config at public/projects/${props.projectSlug}/project.json (HTTP ${response.status}). Create public/projects/${props.projectSlug}/project.json before rendering UniversalProductVideo.`,
      );
    }
    const rawJson: unknown = await response.json();
    config = UniversalProjectSchema.parse(rawJson);
  }

  const durationInFrames = Math.max(
    1,
    Math.round(config.durationSeconds * STUDIO_FPS),
  );

  return {
    durationInFrames,
    fps: STUDIO_FPS,
    width: CANVAS_WIDTH,
    height: CANVAS_HEIGHT,
    props: {
      ...props,
      projectSlug: config.slug,
      projectConfig: config,
    },
  };
};

/**
 * Optional opening .mp4/.mov hook clip layer from public/projects/<slug>/clips/.
 * Skips silently if the clip file does not exist yet.
 */
const HookClipLayer: React.FC<{
  readonly slug: string;
  readonly file: string;
  readonly durationInFrames: number;
}> = ({ slug, file, durationInFrames }) => {
  const frame = useCurrentFrame();
  const clipPath = file.includes("/")
    ? resolveProjectAsset(slug, file)
    : `projects/${slug}/clips/${normalizePath(file)}`;

  if (!hasPublicAsset(clipPath)) {
    return null;
  }

  const fadeStart = Math.max(0, durationInFrames - 12);
  const opacity = interpolate(frame, [fadeStart, durationInFrames], [1, 0], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
  });

  return (
    <AbsoluteFill style={{ opacity, zIndex: 20 }}>
      <OffthreadVideo
        src={staticFile(clipPath)}
        muted
        style={{
          width: "100%",
          height: "100%",
          objectFit: "cover",
        }}
      />
    </AbsoluteFill>
  );
};

/**
 * Single data-driven 3D beat: mounts <Product3DStage />, optional <WireframeHuman />,
 * and safe-zone-locked minimal sans-serif headline + callout pills.
 *
 * Safe-zone lock: <SafeFrame> clears top 270px and right 173px (>15%),
 * and extra bottom padding clears the full bottom 25% (480px) TikTok UI zone.
 */
const UniversalBeatScene: React.FC<{
  readonly config: UniversalProjectConfig;
  readonly beat: UniversalBeat;
  readonly beatIndex: number;
  readonly beatStartFrame: number;
  readonly themePreset: StudioThemePreset;
  readonly accentColor: string;
}> = ({
  config,
  beat,
  beatIndex,
  beatStartFrame,
  themePreset,
  accentColor,
}) => {
  const frame = useCurrentFrame();
  const { fps, durationInFrames } = useVideoConfig();

  // Support multi-angle real cutout sequences (`beat.assets`) OR 50/50 dual sequence
  const hasMultiAssets = Array.isArray(beat.assets) && beat.assets.length > 0;
  const multiAngleIndex = hasMultiAssets
    ? Math.min(
        beat.assets!.length - 1,
        Math.floor((frame / Math.max(1, durationInFrames)) * beat.assets!.length),
      )
    : 0;
  const activeAngleLabel = hasMultiAssets
    ? beat.assetLabels?.[multiAngleIndex]
    : undefined;

  const isSequenceDual =
    !hasMultiAssets &&
    beat.dualLayout === "sequence" &&
    Boolean(beat.asset) &&
    Boolean(beat.compareAsset);
  const inSecondHalf = isSequenceDual && frame >= Math.floor(durationInFrames / 2);

  const primaryRaw = hasMultiAssets
    ? beat.assets![multiAngleIndex]
    : isSequenceDual
      ? inSecondHalf
        ? beat.compareAsset
        : beat.asset
      : beat.asset;
  const secondaryRaw =
    hasMultiAssets || isSequenceDual ? undefined : beat.compareAsset;

  const primary = resolveOneToOneAsset(config.slug, primaryRaw);
  const secondary = resolveOneToOneAsset(config.slug, secondaryRaw);

  const enterOpacity =
    beatIndex === 0
      ? 1
      : interpolate(frame, [0, 8], [0, 1], {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
        });
  const exitOpacity =
    beatIndex === config.beats.length - 1
      ? 1
      : interpolate(
          frame,
          [Math.max(8, durationInFrames - 8), Math.max(9, durationInFrames - 1)],
          [1, 0],
          {
            extrapolateLeft: "clamp",
            extrapolateRight: "clamp",
          },
        );
  const sceneOpacity = Math.min(enterOpacity, exitOpacity);

  // Beat 1 hook MUST be 100% visible at Frame 0 (0.00s) with zero fade-in delay.
  const headlineProgress =
    beatIndex === 0
      ? 1
      : spring({
          frame,
          fps,
          config: { damping: 18, stiffness: 185 },
        });

  // Resolve active wireframeHuman (per-beat override takes precedence over top-level config)
  const beatHuman = beat.wireframeHuman;
  const globalHuman = config.wireframeHuman;
  const globalOverlaps =
    Boolean(globalHuman) &&
    (globalHuman!.endSec === undefined || beat.endSec > (globalHuman!.startSec ?? 0)) &&
    (globalHuman!.startSec === undefined || beat.startSec < (globalHuman!.endSec ?? config.durationSeconds));

  const activeHuman = beatHuman ?? (globalOverlaps ? globalHuman : undefined);
  const showHuman =
    Boolean(activeHuman) && hasHumanAnimation(activeHuman!.fbxFile);

  const humanMode = activeHuman?.compareMode ?? "single";
  const humanZone = mapHighlightZone(activeHuman?.highlightZone);
  const humanHighlightColor =
    activeHuman?.highlightColor ??
    (humanZone === "lower-back" ? "#F59E0B" : accentColor);
  const humanOffsetFrames =
    activeHuman && activeHuman.startSec !== undefined
      ? Math.max(0, beatStartFrame - Math.round(activeHuman.startSec * fps))
      : 0;

  // Determine left/right compare pills (from wireframeHuman split-compare or beat.compareLabels)
  const splitLabels: readonly [string, string] | null =
    showHuman && humanMode === "split-compare"
      ? [
          activeHuman?.leftLabel ?? beat.compareLabels?.[0] ?? "BELTLESS",
          activeHuman?.rightLabel ?? beat.compareLabels?.[1] ?? "BELTED",
        ]
      : beat.compareLabels ?? null;

  const isHumanOnlyBeat = showHuman && !beat.asset && !hasMultiAssets;
  const isHumanSplitCompare = showHuman && humanMode === "split-compare";
  const effectiveCamera = isHumanSplitCompare
    ? "split-compare"
    : beat.cameraPreset;

  return (
    <AbsoluteFill style={{ opacity: sceneOpacity }}>
      <Product3DStage
        projectSlug={config.slug}
        theme={config.theme}
        accentColor={accentColor}
        modelPath={primary.modelPath}
        cutoutPath={primary.cutoutPath}
        forceCutoutFallback={primary.forceCutoutFallback}
        compareModelPath={secondary.modelPath}
        compareCutoutPath={secondary.cutoutPath}
        cameraMotion={effectiveCamera}
        humanCameraMode={showHuman ? humanMode : undefined}
        hideProductPlaceholder={isHumanOnlyBeat}
        showCalloutAccents={!showHuman && themePreset.showLeaderLines}
        slotLabel={(primaryRaw ?? "REAL 1-TO-1 ASSET").toUpperCase()}
      >
        {showHuman && activeHuman ? (
          <WireframeHuman
            animation={activeHuman.fbxFile}
            compareMode={humanMode}
            frameOffset={humanOffsetFrames}
            leftPlaybackRate={activeHuman.leftPlaybackRate ?? 0.75}
            rightPlaybackRate={activeHuman.rightPlaybackRate ?? 1.0}
            splitSpacing={1.16}
            targetHeight={isHumanSplitCompare ? 2.0 : 2.18}
            position={[0, -1.35, isHumanOnlyBeat ? 0 : -0.55]}
            wireframeColor={accentColor}
            emissiveColor="#67E8F9"
            highlights={
              humanZone
                ? [
                    {
                      zone: humanZone,
                      color: humanHighlightColor,
                      bracing360: humanZone === "core",
                    },
                  ]
                : []
            }
          />
        ) : null}
      </Product3DStage>

      {/* Safe-Zone UI Overlay: clears top 270px, right 173px (>15%), and bottom 480px (25%) */}
      <SafeFrame
        padding={16}
        style={{
          paddingBottom: 64,
          justifyContent: "space-between",
          pointerEvents: "none",
        }}
      >
        {/* Top Headline Block */}
        <div
          style={{
            backgroundColor: themePreset.ui.surface,
            border: `1.5px solid ${themePreset.ui.border}`,
            borderRadius: 20,
            padding: "22px 26px",
            backdropFilter: "blur(12px)",
            opacity: headlineProgress,
            translate: `0px ${interpolate(headlineProgress, [0, 1], [22, 0])}px`,
          }}
        >
          <div
            style={{
              display: "inline-flex",
              alignItems: "center",
              gap: 10,
              fontFamily: mono.fontFamily,
              fontSize: 19,
              fontWeight: 700,
              letterSpacing: "0.09em",
              textTransform: "uppercase",
              color: accentColor,
              marginBottom: 10,
            }}
          >
            <span>{String(beatIndex + 1).padStart(2, "0")}</span>
            <span style={{ opacity: 0.45 }}>/</span>
            <span>{config.slug.replace(/-/g, " ")}</span>
          </div>

          <div
            style={{
              fontFamily: sans.fontFamily,
              fontSize: 52,
              fontWeight: 800,
              lineHeight: 1.08,
              letterSpacing: "-0.025em",
              color: themePreset.ui.textPrimary,
            }}
          >
            {beat.headline}
          </div>

          {beat.subtext ? (
            <div
              style={{
                marginTop: 10,
                fontFamily: sans.fontFamily,
                fontSize: 25,
                fontWeight: 500,
                lineHeight: 1.32,
                color: themePreset.ui.textSecondary,
              }}
            >
              {beat.subtext}
            </div>
          ) : null}
        </div>

        {/* Bottom Safe-Zone Pills: anchored cleanly below the lifters' feet inside bottom safe zone */}
        {isHumanSplitCompare && splitLabels ? (
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 12,
            }}
          >
            {splitLabels.map((lbl, idx) => {
              const isLeft = idx === 0;
              const borderColor = isLeft ? "#F59E0B" : "#22D3EE";
              const labelColor = isLeft ? "#FCD34D" : "#67E8F9";
              const calloutText = beat.callouts?.[idx];
              const chipDelay = 4 + idx * 6;
              const chipProgress = interpolate(
                frame,
                [chipDelay, chipDelay + 10],
                [0, 1],
                {
                  extrapolateLeft: "clamp",
                  extrapolateRight: "clamp",
                  easing: Easing.bezier(0.22, 1, 0.36, 1),
                },
              );

              return (
                <div
                  key={`${lbl}-${idx}`}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    gap: 8,
                  }}
                >
                  {/* Primary lifter label pill (dark frosted) */}
                  <div
                    style={{
                      display: "flex",
                      alignItems: "center",
                      justifyContent: "center",
                      gap: 10,
                      backgroundColor: "rgba(7, 13, 24, 0.88)",
                      backdropFilter: "blur(14px)",
                      color: labelColor,
                      border: `2px solid ${borderColor}`,
                      borderRadius: 14,
                      padding: "11px 14px",
                      fontFamily: mono.fontFamily,
                      fontSize: 22,
                      fontWeight: 700,
                      letterSpacing: "0.08em",
                    }}
                  >
                    <span
                      style={{
                        width: 10,
                        height: 10,
                        borderRadius: 999,
                        backgroundColor: borderColor,
                        boxShadow: `0 0 10px ${borderColor}`,
                        flexShrink: 0,
                      }}
                    />
                    <span>{lbl}</span>
                  </div>

                  {/* Paired biomechanical callout pill directly underneath (dark frosted) */}
                  {calloutText ? (
                    <div
                      style={{
                        textAlign: "center",
                        backgroundColor: "rgba(7, 13, 24, 0.84)",
                        backdropFilter: "blur(12px)",
                        color: isLeft ? "#FDE68A" : "#E0F2FE",
                        border: `1.5px solid ${
                          isLeft
                            ? "rgba(245, 158, 11, 0.62)"
                            : "rgba(34, 211, 238, 0.65)"
                        }`,
                        borderRadius: 999,
                        padding: "9px 14px",
                        fontFamily: mono.fontFamily,
                        fontSize: 19,
                        fontWeight: 700,
                        letterSpacing: "0.04em",
                        opacity: chipProgress,
                        translate: `0px ${interpolate(chipProgress, [0, 1], [10, 0])}px`,
                      }}
                    >
                      {calloutText}
                    </div>
                  ) : null}
                </div>
              );
            })}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {activeAngleLabel ? (
              <div style={{ display: "flex", alignItems: "center" }}>
                <div
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: 10,
                    backgroundColor: "rgba(7, 13, 24, 0.88)",
                    backdropFilter: "blur(12px)",
                    color: accentColor,
                    border: `1.5px solid ${accentColor}`,
                    borderRadius: 999,
                    padding: "9px 20px",
                    fontFamily: mono.fontFamily,
                    fontSize: 20,
                    fontWeight: 700,
                    letterSpacing: "0.08em",
                    textTransform: "uppercase",
                  }}
                >
                  <span
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 999,
                      backgroundColor: accentColor,
                      boxShadow: `0 0 8px ${accentColor}`,
                    }}
                  />
                  <span>{activeAngleLabel}</span>
                </div>
              </div>
            ) : null}

            {splitLabels ? (
              <div style={{ display: "flex", gap: 12 }}>
                {splitLabels.map((lbl, idx) => (
                  <div
                    key={`${lbl}-${idx}`}
                    style={{
                      flex: 1,
                      textAlign: "center",
                      backgroundColor:
                        idx === 1 ? "rgba(7, 13, 24, 0.88)" : "rgba(7, 13, 24, 0.84)",
                      backdropFilter: "blur(12px)",
                      color: idx === 1 ? accentColor : themePreset.ui.textPrimary,
                      border: `2px solid ${
                        idx === 1 ? accentColor : themePreset.ui.border
                      }`,
                      borderRadius: 14,
                      padding: "11px 16px",
                      fontFamily: mono.fontFamily,
                      fontSize: 21,
                      fontWeight: 700,
                      letterSpacing: "0.07em",
                    }}
                  >
                    {lbl}
                  </div>
                ))}
              </div>
            ) : null}

            {beat.callouts && beat.callouts.length > 0 ? (
              <div
                style={{
                  display: "flex",
                  flexWrap: "wrap",
                  gap: 10,
                }}
              >
                {beat.callouts.map((text, idx) => {
                  const chipDelay = beatIndex === 0 ? 0 : 10 + idx * 8;
                  const chipProgress =
                    beatIndex === 0
                      ? 1
                      : interpolate(
                          frame,
                          [chipDelay, chipDelay + 12],
                          [0, 1],
                          {
                            extrapolateLeft: "clamp",
                            extrapolateRight: "clamp",
                            easing: Easing.bezier(0.22, 1, 0.36, 1),
                          },
                        );
                  const isLastCta =
                    beatIndex === config.beats.length - 1 &&
                    idx === beat.callouts!.length - 1;

                  return (
                    <div
                      key={`${text}-${idx}`}
                      style={{
                        backgroundColor: isLastCta
                          ? accentColor
                          : "rgba(7, 13, 24, 0.84)",
                        backdropFilter: "blur(12px)",
                        color: isLastCta
                          ? themePreset.ui.accentText
                          : themePreset.ui.textPrimary,
                        border: `1.5px solid ${
                          isLastCta ? accentColor : themePreset.ui.border
                        }`,
                        borderRadius: 999,
                        padding: "11px 22px",
                        fontFamily: isLastCta ? sans.fontFamily : mono.fontFamily,
                        fontSize: isLastCta ? 25 : 21,
                        fontWeight: isLastCta ? 800 : 700,
                        letterSpacing: isLastCta ? "-0.01em" : "0.04em",
                        opacity: chipProgress,
                        translate: `0px ${interpolate(chipProgress, [0, 1], [14, 0])}px`,
                      }}
                    >
                      {text}
                    </div>
                  );
                })}
              </div>
            ) : null}
          </div>
        )}
      </SafeFrame>
    </AbsoluteFill>
  );
};

/**
 * Fail-safe Auto-Audio & SFX layer reading from `public/shared/audio/`.
 * - BGM plays at -18 dB with smooth fade-in / fade-out when present.
 * - SFX triggers whoosh.mp3 on beat transitions, click.mp3 on hook entry, and
 *   pop.mp3 on callout reveals when present.
 * - Silently skips any missing file so renders NEVER crash.
 */
const UniversalAudioLayer: React.FC<{
  readonly config: UniversalProjectConfig;
}> = ({ config }) => {
  const { fps, durationInFrames } = useVideoConfig();

  const bgmRelPath = config.audio?.bgm
    ? resolveAudioPath(config.audio.bgm, SHARED_BGM_DIR)
    : null;
  const hasBgm = bgmRelPath !== null && hasPublicAsset(bgmRelPath);

  const sfxEnabled = config.audio?.sfx === true;
  const whooshPath = `${SHARED_SFX_DIR}/whoosh.mp3`;
  const clickPath = `${SHARED_SFX_DIR}/click.mp3`;
  const popPath = `${SHARED_SFX_DIR}/pop.mp3`;

  const hasWhoosh = sfxEnabled && hasPublicAsset(whooshPath);
  const hasClick = sfxEnabled && hasPublicAsset(clickPath);
  const hasPop = sfxEnabled && hasPublicAsset(popPath);

  const fadeInFrames = 24;
  const fadeOutFrames = 48;

  const sfxEvents: Array<{
    readonly key: string;
    readonly from: number;
    readonly src: string;
    readonly volume: number;
  }> = [];

  if (sfxEnabled) {
    config.beats.forEach((beat, beatIdx) => {
      const startFrame = Math.max(0, Math.round(beat.startSec * fps));
      if (startFrame >= durationInFrames) return;

      if (beatIdx === 0 && hasClick) {
        sfxEvents.push({
          key: `beat-0-click`,
          from: startFrame + 2,
          src: staticFile(clickPath),
          volume: 0.32,
        });
      } else if (beatIdx > 0 && hasWhoosh) {
        sfxEvents.push({
          key: `beat-${beatIdx}-whoosh`,
          from: startFrame,
          src: staticFile(whooshPath),
          volume: 0.36,
        });
      }

      if (beat.callouts && (hasPop || hasClick)) {
        const calloutSrc = staticFile(hasPop ? popPath : clickPath);
        beat.callouts.forEach((_, cIdx) => {
          const popFrame = startFrame + 14 + cIdx * 10;
          if (popFrame < durationInFrames) {
            sfxEvents.push({
              key: `beat-${beatIdx}-callout-${cIdx}`,
              from: popFrame,
              src: calloutSrc,
              volume: 0.26,
            });
          }
        });
      }
    });
  }

  return (
    <>
      {hasBgm && bgmRelPath ? (
        <Audio
          src={staticFile(bgmRelPath)}
          loop
          volume={(f) => {
            const fadeIn = interpolate(f, [0, fadeInFrames], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            });
            const outStart = Math.max(fadeInFrames, durationInFrames - fadeOutFrames);
            const fadeOut = interpolate(
              f,
              [outStart, Math.max(outStart + 1, durationInFrames - 1)],
              [1, 0],
              {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              },
            );
            return BGM_VOLUME_MINUS_18DB * Math.min(fadeIn, fadeOut);
          }}
        />
      ) : null}

      {sfxEvents.map((ev) => (
        <Sequence
          key={ev.key}
          name={`SFX:${ev.key}`}
          from={ev.from}
          durationInFrames={Math.max(1, durationInFrames - ev.from)}
          layout="none"
        >
          <Audio src={ev.src} volume={ev.volume} />
        </Sequence>
      ))}
    </>
  );
};

/**
 * Data-Driven Universal 3D Product Video Engine.
 * Driven 100% by `public/projects/<slug>/project.json` — zero per-product React files needed.
 */
export const UniversalProductVideo: React.FC<UniversalVideoProps> = ({
  projectSlug,
  showSafeZones = false,
  projectConfig,
}) => {
  const { fps, durationInFrames } = useVideoConfig();

  if (!projectConfig) {
    return (
      <AbsoluteFill
        style={{
          backgroundColor: "#081121",
          alignItems: "center",
          justifyContent: "center",
          color: "#F8FAFC",
          fontFamily: mono.fontFamily,
          fontSize: 26,
          padding: 48,
          textAlign: "center",
        }}
      >
        Missing projectConfig for &quot;{projectSlug}&quot;. Ensure public/projects/{projectSlug}/project.json exists.
        <SafeZoneGuide visible={showSafeZones} />
      </AbsoluteFill>
    );
  }

  const themePreset = STUDIO_THEMES[projectConfig.theme];
  const accentColor = projectConfig.accentColor ?? themePreset.accentColor;

  return (
    <AbsoluteFill style={{ backgroundColor: themePreset.backgroundColor }}>
      {/* Data-driven 3D beat timeline */}
      {projectConfig.beats.map((beat, idx) => {
        const startFrame = Math.max(0, Math.round(beat.startSec * fps));
        const endFrame = Math.min(
          durationInFrames,
          Math.round(beat.endSec * fps),
        );
        const beatFrames = Math.max(1, endFrame - startFrame);

        return (
          <Sequence
            key={`beat-${idx}-${beat.startSec}`}
            name={`Beat ${idx + 1}: ${beat.headline.slice(0, 28)}`}
            from={startFrame}
            durationInFrames={beatFrames}
          >
            <UniversalBeatScene
              config={projectConfig}
              beat={beat}
              beatIndex={idx}
              beatStartFrame={startFrame}
              themePreset={themePreset}
              accentColor={accentColor}
            />
          </Sequence>
        );
      })}

      {/* Optional opening 0-2.5s video hook clip from clips/ */}
      {projectConfig.hookClip ? (
        <Sequence
          name="Hook Clip"
          from={0}
          durationInFrames={Math.max(
            1,
            Math.min(
              durationInFrames,
              Math.round(projectConfig.hookClip.durationSec * fps),
            ),
          )}
        >
          <HookClipLayer
            slug={projectConfig.slug}
            file={projectConfig.hookClip.file}
            durationInFrames={Math.max(
              1,
              Math.round(projectConfig.hookClip.durationSec * fps),
            )}
          />
        </Sequence>
      ) : null}

      {/* Fail-safe auto-BGM (-18dB) & auto-SFX layer */}
      <UniversalAudioLayer config={projectConfig} />

      {/* Topmost TikTok Safe-Zone Audit Guide */}
      <SafeZoneGuide visible={showSafeZones} />
    </AbsoluteFill>
  );
};
