import type { TrialMeta } from "../../../../engine/types";
import {
  ATLAS_DURATION_FRAMES,
  ATLAS_FPS,
  buildAtlasSfxCues,
} from "../../timeline";

export const ATLAS_T01_META: TrialMeta = {
  trialId: "t01",
  compositionId: "AtlasBeltT01",
  projectSlug: "atlas-lever-belt",
  styleKitId: "_starter-blueprint",
  hypothesis:
    "Dark CAD blueprint grid, hairline callouts, telemetry rings, and a light graph-paper contrast flip on Beat 5 build biomechanics authority for powerlifters.",
  fps: ATLAS_FPS,
  durationInFrames: ATLAS_DURATION_FRAMES, // 1440 frames = 24.00s @ 60fps
  aiDisclosureRequired: true,
};

export const ATLAS_T01_SFX_CUES = buildAtlasSfxCues("blueprint");
