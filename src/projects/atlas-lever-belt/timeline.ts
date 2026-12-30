import { STUDIO_FPS } from "../../engine/safeZones";
import {
  calculateSegmentStartFrames,
  calculateTimelineDuration,
  type TimelineSegment,
} from "../../engine/timelineMath";
import type { SfxCue } from "../../engine/types";

/**
 * Shared 24.00-second (1440 frames @ 60fps) TransitionSeries timeline.
 *
 * Beat pacing (net visual durations):
 *   Beat 1 (Hook):      3.5s = 210f  (seq 222f - 12f transition)
 *   Beat 2 (Torso):     4.0s = 240f  (seq 252f - 12f transition)
 *   Beat 3 (Telemetry): 3.5s = 210f  (seq 222f - 12f transition)
 *   Beat 4 (Deadlift):  4.0s = 240f  (seq 252f - 12f transition)
 *   Beat 5 (Fit Tip):   2.5s = 150f  (seq 162f - 12f transition)
 *   Beat 6 (Product):   4.0s = 240f  (seq 252f - 12f transition)
 *   Beat 7 (CTA):       2.5s = 150f  (seq 150f)
 *
 * Exact total: 1512 - (6 * 12) = 1440 frames = 24.00s @ 60fps.
 */
export const ATLAS_TRANSITION_FRAMES = 12;

export const ATLAS_TIMELINE: readonly TimelineSegment[] = [
  { id: "beat1Hook", durationInFrames: 222, transitionAfterFrames: ATLAS_TRANSITION_FRAMES },
  { id: "beat2Torso", durationInFrames: 252, transitionAfterFrames: ATLAS_TRANSITION_FRAMES },
  { id: "beat3Telemetry", durationInFrames: 222, transitionAfterFrames: ATLAS_TRANSITION_FRAMES },
  { id: "beat4Deadlift", durationInFrames: 252, transitionAfterFrames: ATLAS_TRANSITION_FRAMES },
  { id: "beat5Tip", durationInFrames: 162, transitionAfterFrames: ATLAS_TRANSITION_FRAMES },
  { id: "beat6Product", durationInFrames: 252, transitionAfterFrames: ATLAS_TRANSITION_FRAMES },
  { id: "beat7Cta", durationInFrames: 150 },
] as const;

export const ATLAS_FPS = STUDIO_FPS;
export const ATLAS_DURATION_FRAMES = calculateTimelineDuration(ATLAS_TIMELINE); // 1440 frames
export const ATLAS_START_FRAMES = calculateSegmentStartFrames(ATLAS_TIMELINE);

/**
 * Expected asset paths relative to public/.
 * Missing files gracefully render labeled MediaStage placeholders until uploaded.
 */
export const ATLAS_ASSETS = {
  squatBeltless: "projects/atlas-lever-belt/keyframes/squat-beltless.jpg",
  squatBelted: "projects/atlas-lever-belt/keyframes/squat-belted.jpg",
  torsoBeltless: "projects/atlas-lever-belt/keyframes/torso-beltless.jpg",
  torsoBelted: "projects/atlas-lever-belt/keyframes/torso-belted.jpg",
  deadliftBeltless: "projects/atlas-lever-belt/keyframes/deadlift-beltless.jpg",
  deadliftBelted: "projects/atlas-lever-belt/keyframes/deadlift-belted.jpg",
  belt10mmRed: "projects/atlas-lever-belt/product/belt-10mm-red.png",
  belt13mmBlack: "projects/atlas-lever-belt/product/belt-13mm-black.png",
  beltDuoHero: "projects/atlas-lever-belt/product/belt-duo-hero.png",
  leverBuckleCloseup: "projects/atlas-lever-belt/product/lever-buckle-closeup.png",
  beltEmbossedDetail: "projects/atlas-lever-belt/product/belt-embossed-detail.png",
  gearBag: "projects/atlas-lever-belt/product/gear-bag.png",
} as const;

/**
 * Frame-accurate SFX cues aligned to beat entries, diagonal wipes, and reveals.
 * Falls back cleanly to built-in @remotion/sfx presets when custom sfx/ files are empty.
 */
export const buildAtlasSfxCues = (variant: "blueprint" | "minimal"): readonly SfxCue[] => {
  const s = ATLAS_START_FRAMES;
  const swapPreset = variant === "blueprint" ? "uiSwitch" : "pageTurn";
  const wipePreset = variant === "blueprint" ? "whoosh" : "whip";

  return [
    {
      id: "beat1-hook-in",
      fromFrame: s.beat1Hook + 2,
      assetPath: "projects/atlas-lever-belt/sfx/hook-in.wav",
      fallbackPreset: swapPreset,
      volume: 0.34,
    },
    {
      id: "beat1-squat-wipe",
      fromFrame: s.beat1Hook + 54,
      assetPath: "projects/atlas-lever-belt/sfx/squat-wipe.wav",
      fallbackPreset: wipePreset,
      volume: 0.42,
    },
    {
      id: "beat2-torso-in",
      fromFrame: s.beat2Torso,
      assetPath: "projects/atlas-lever-belt/sfx/torso-in.wav",
      fallbackPreset: "whoosh",
      volume: 0.34,
    },
    {
      id: "beat2-360-wall-snap",
      fromFrame: s.beat2Torso + 96,
      assetPath: "projects/atlas-lever-belt/sfx/wall-snap.wav",
      fallbackPreset: "shutterModern",
      volume: 0.36,
    },
    {
      id: "beat3-telemetry-in",
      fromFrame: s.beat3Telemetry,
      assetPath: "projects/atlas-lever-belt/sfx/telemetry-in.wav",
      fallbackPreset: swapPreset,
      volume: 0.34,
    },
    {
      id: "beat3-gauge2-tick",
      fromFrame: s.beat3Telemetry + 26,
      assetPath: "projects/atlas-lever-belt/sfx/gauge-tick.wav",
      fallbackPreset: "mouseClick",
      volume: 0.32,
    },
    {
      id: "beat4-deadlift-in",
      fromFrame: s.beat4Deadlift,
      assetPath: "projects/atlas-lever-belt/sfx/deadlift-in.wav",
      fallbackPreset: "whoosh",
      volume: 0.36,
    },
    {
      id: "beat4-deadlift-wipe",
      fromFrame: s.beat4Deadlift + 56,
      assetPath: "projects/atlas-lever-belt/sfx/deadlift-wipe.wav",
      fallbackPreset: wipePreset,
      volume: 0.42,
    },
    {
      id: "beat5-tip-flip",
      fromFrame: s.beat5Tip,
      assetPath: "projects/atlas-lever-belt/sfx/tip-flip.wav",
      fallbackPreset: "pageTurn",
      volume: 0.38,
    },
    {
      id: "beat6-product-10mm",
      fromFrame: s.beat6Product,
      assetPath: "projects/atlas-lever-belt/sfx/product-10mm.wav",
      fallbackPreset: "shutterModern",
      volume: 0.40,
    },
    {
      id: "beat6-product-13mm-switch",
      fromFrame: s.beat6Product + 126,
      assetPath: "projects/atlas-lever-belt/sfx/product-13mm.wav",
      fallbackPreset: "uiSwitch",
      volume: 0.38,
    },
    {
      id: "beat7-cta-chime",
      fromFrame: s.beat7Cta + 4,
      assetPath: "projects/atlas-lever-belt/sfx/cta-chime.wav",
      fallbackPreset: "ding",
      volume: 0.35,
    },
  ];
};
