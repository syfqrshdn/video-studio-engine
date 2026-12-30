import { STUDIO_FPS } from "../../../../engine/safeZones";
import {
  calculateSegmentStartFrames,
  calculateTimelineDuration,
  type TimelineSegment,
} from "../../../../engine/timelineMath";
import type { SfxCue, TrialMeta } from "../../../../engine/types";

export const T03_TIMELINE: readonly TimelineSegment[] = [
  { id: "hero3d", durationInFrames: 165, transitionAfterFrames: 15 },
  { id: "cta3d", durationInFrames: 150 },
] as const;

export const T03_DURATION_FRAMES = calculateTimelineDuration(T03_TIMELINE); // 300 frames = 5.00s @ 60fps
export const T03_START_FRAMES = calculateSegmentStartFrames(T03_TIMELINE);

export const T03_META: TrialMeta = {
  trialId: "t03",
  compositionId: "Template3D",
  projectSlug: "_template",
  styleKitId: "_starter-blueprint",
  hypothesis:
    "Headless WebGL smoke test proving @remotion/three <Product3DStage /> renders deterministic 3D CAD grid, rim lights, 3D callout leaders, and 1-to-1 real product cutout plane with zero blank/black frames on ubuntu-latest CI.",
  fps: STUDIO_FPS,
  durationInFrames: T03_DURATION_FRAMES,
  aiDisclosureRequired: false,
};

export const T03_SFX_CUES: readonly SfxCue[] = [
  {
    id: "stage-3d-in",
    fromFrame: T03_START_FRAMES.hero3d + 2,
    fallbackPreset: "uiSwitch",
    volume: 0.34,
  },
  {
    id: "stage-3d-push",
    fromFrame: T03_START_FRAMES.cta3d,
    fallbackPreset: "whoosh",
    volume: 0.36,
  },
];
