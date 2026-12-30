import { STUDIO_FPS } from "../../../../engine/safeZones";
import {
  calculateSegmentStartFrames,
  calculateTimelineDuration,
  type TimelineSegment,
} from "../../../../engine/timelineMath";
import type { SfxCue, TrialMeta } from "../../../../engine/types";

export const T02_TIMELINE: readonly TimelineSegment[] = [
  { id: "hook", durationInFrames: 105, transitionAfterFrames: 15 },
  { id: "proof", durationInFrames: 120, transitionAfterFrames: 15 },
  { id: "cta", durationInFrames: 105 },
] as const;

export const T02_DURATION_FRAMES = calculateTimelineDuration(T02_TIMELINE); // 300 frames = 5.00s @ 60fps
export const T02_START_FRAMES = calculateSegmentStartFrames(T02_TIMELINE);

export const T02_META: TrialMeta = {
  trialId: "t02",
  compositionId: "TemplateT02",
  projectSlug: "_template",
  styleKitId: "_starter-minimal",
  hypothesis:
    "Warm-white editorial layout with highlighter swipe and tilted cards proves hot-swappable UI using identical copy.",
  fps: STUDIO_FPS,
  durationInFrames: T02_DURATION_FRAMES,
  aiDisclosureRequired: false,
};

export const T02_SFX_CUES: readonly SfxCue[] = [
  {
    id: "hook-enter",
    fromFrame: T02_START_FRAMES.hook + 2,
    assetPath: "projects/_template/sfx/hook.wav",
    fallbackPreset: "pageTurn",
    volume: 0.35,
  },
  {
    id: "transition-proof",
    fromFrame: T02_START_FRAMES.proof,
    assetPath: "projects/_template/sfx/whoosh.wav",
    fallbackPreset: "whip",
    volume: 0.36,
  },
  {
    id: "transition-cta",
    fromFrame: T02_START_FRAMES.cta,
    assetPath: "projects/_template/sfx/cta.wav",
    fallbackPreset: "ding",
    volume: 0.34,
  },
];
