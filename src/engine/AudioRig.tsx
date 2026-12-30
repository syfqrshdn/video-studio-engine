import type React from "react";
import {
  ding,
  mouseClick,
  pageTurn,
  shutterModern,
  uiSwitch,
  whip,
  whoosh,
} from "@remotion/sfx";
import {
  Audio,
  Sequence,
  interpolate,
  staticFile,
  useVideoConfig,
} from "remotion";
import { hasPublicAsset } from "./MediaStage";
import type { AmbientBedConfig, SfxCue, SfxPresetId } from "./types";

const SFX_PRESET_MAP: Record<SfxPresetId, string> = {
  whoosh,
  whip,
  pageTurn,
  uiSwitch,
  mouseClick,
  shutterModern,
  ding,
};

const normalizePublicPath = (p: string): string => {
  return p.replace(/^\/+/, "");
};

const resolveCueSrc = (cue: SfxCue): string | null => {
  if (cue.assetPath && hasPublicAsset(cue.assetPath)) {
    return /^https?:\/\//i.test(cue.assetPath)
      ? cue.assetPath
      : staticFile(normalizePublicPath(cue.assetPath));
  }
  if (cue.fallbackPreset) {
    return SFX_PRESET_MAP[cue.fallbackPreset];
  }
  return null;
};

export type AudioRigProps = {
  readonly cues: readonly SfxCue[];
  readonly ambientBed?: AmbientBedConfig;
  readonly muted?: boolean;
};

/**
 * Frame-accurate SFX and ambient bed rig.
 * - Uses custom public/ SFX files when present.
 * - Automatically falls back to @remotion/sfx presets when custom files are absent.
 * - Applies smooth loop fade-in / fade-out volume envelopes on ambient beds.
 */
export const AudioRig: React.FC<AudioRigProps> = ({
  cues,
  ambientBed,
  muted = false,
}) => {
  const { durationInFrames } = useVideoConfig();

  if (muted) {
    return null;
  }

  const ambientHasAsset =
    ambientBed?.assetPath !== undefined && hasPublicAsset(ambientBed.assetPath);
  const ambientSrc =
    ambientHasAsset && ambientBed?.assetPath
      ? /^https?:\/\//i.test(ambientBed.assetPath)
        ? ambientBed.assetPath
        : staticFile(normalizePublicPath(ambientBed.assetPath))
      : null;

  const bedTargetVol = ambientBed?.volume ?? 0.16;
  const fadeIn = Math.max(1, ambientBed?.fadeInFrames ?? 24);
  const fadeOut = Math.max(1, ambientBed?.fadeOutFrames ?? 30);

  return (
    <>
      {ambientSrc ? (
        <Audio
          src={ambientSrc}
          loop={ambientBed?.loop ?? true}
          volume={(f) => {
            const inGain = interpolate(f, [0, fadeIn], [0, 1], {
              extrapolateLeft: "clamp",
              extrapolateRight: "clamp",
            });
            const outStart = Math.max(fadeIn, durationInFrames - fadeOut);
            const outGain = interpolate(
              f,
              [outStart, Math.max(outStart + 1, durationInFrames - 1)],
              [1, 0],
              {
                extrapolateLeft: "clamp",
                extrapolateRight: "clamp",
              },
            );
            return bedTargetVol * Math.min(inGain, outGain);
          }}
        />
      ) : null}

      {cues.map((cue) => {
        const src = resolveCueSrc(cue);
        if (!src || cue.fromFrame >= durationInFrames) {
          return null;
        }

        const safeFrom = Math.max(0, Math.round(cue.fromFrame));
        const maxAvailable = Math.max(1, durationInFrames - safeFrom);
        const seqDuration =
          cue.durationInFrames !== undefined
            ? Math.min(cue.durationInFrames, maxAvailable)
            : maxAvailable;

        return (
          <Sequence
            key={cue.id}
            name={`SFX:${cue.id}`}
            from={safeFrom}
            durationInFrames={seqDuration}
            layout="none"
          >
            <Audio
              src={src}
              volume={cue.volume ?? 0.38}
              playbackRate={cue.playbackRate ?? 1}
            />
          </Sequence>
        );
      })}
    </>
  );
};
