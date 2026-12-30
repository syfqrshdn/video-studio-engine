import {
  STUDIO_FPS,
} from "../../../../engine/safeZones";
import {
  calculateSegmentStartFrames,
  calculateTimelineDuration,
  type TimelineSegment,
} from "../../../../engine/timelineMath";
import type { SfxCue, TrialMeta } from "../../../../engine/types";

export const T01_TIMELINE: readonly TimelineSegment[] = [
  { id: "hook", durationInFrames: 105, transitionAfterFrames: 15 },
  { id: "proof", durationInFrames: 120, transitionAfterFrames: 15 },
  { id: "cta", durationInFrames: 105 },
] as const;

export const T01_DURATION_FRAMES = calculateTimelineDuration(T01_TIMELINE); // 300 frames = 5.00s @ 60fps
export const T01_START_FRAMES = calculateSegmentStartFrames(T01_TIMELINE);

export const T01_META: TrialMeta = {
  trialId: "t01",
  compositionId: "TemplateT01",
  projectSlug: "_template",
  styleKitId: "_starter-blueprint",
  hypothesis:
    "Dark CAD blueprint aesthetic with @remotion/paths L-callouts and telemetry ring proves technical precision inside TikTok safe zones.",
  fps: STUDIO_FPS,
  durationInFrames: T01_DURATION_FRAMES,
  aiDisclosureRequired: false,
};

export const T01_SFX_CUES: readonly SfxCue[] = [
  {
    id: "hook-enter",
    fromFrame: T01_START_FRAMES.hook + 2,
    assetPath: "projects/_template/sfx/hook.wav",
    fallbackPreset: "uiSwitch",
    volume: 0.35,
  },
  {
    id: "transition-proof",
    fromFrame: T01_START_FRAMES.proof,
    assetPath: "projects/_template/sfx/whoosh.wav",
    fallbackPreset: "whoosh",
    volume: 0.38,
  },
  {
    id: "transition-cta",
    fromFrame: T01_START_FRAMES.cta,
    assetPath: "projects/_template/sfx/cta.wav",
    fallbackPreset: "ding",
    volume: 0.34,
  },
];
