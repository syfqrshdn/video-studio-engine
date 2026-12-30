import type { TrialMeta } from "../../../../engine/types";
import {
  ATLAS_DURATION_FRAMES,
  ATLAS_FPS,
  buildAtlasSfxCues,
} from "../../timeline";

export const ATLAS_T02_META: TrialMeta = {
  trialId: "t02",
  compositionId: "AtlasBeltT02",
  projectSlug: "atlas-lever-belt",
  styleKitId: "_starter-minimal",
  hypothesis:
    "Clean warm-white editorial layout with high-contrast ink cards and highlighter swipes improves scroll-stop readability on iPhone using identical copy and assets.",
  fps: ATLAS_FPS,
  durationInFrames: ATLAS_DURATION_FRAMES, // 1440 frames = 24.00s @ 60fps
  aiDisclosureRequired: true,
};

export const ATLAS_T02_SFX_CUES = buildAtlasSfxCues("minimal");
