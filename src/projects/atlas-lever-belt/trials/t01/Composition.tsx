import type React from "react";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { wipe } from "@remotion/transitions/wipe";
import { AbsoluteFill } from "remotion";
import type { z } from "zod";
import { AudioRig } from "../../../../engine/AudioRig";
import { SafeZoneGuide } from "../../../../engine/SafeZoneGuide";
import { BaseTrialPropsSchema } from "../../../../engine/types";
import { getStyleKit } from "../../../../styles/registry";
import {
  Beat1HookScene,
  Beat2TorsoScene,
  Beat3TelemetryScene,
  Beat4DeadliftScene,
  Beat5TipScene,
  Beat6ProductScene,
  Beat7CtaScene,
} from "../../scenes";
import { ATLAS_TIMELINE, ATLAS_TRANSITION_FRAMES } from "../../timeline";
import { ATLAS_T01_SFX_CUES } from "./meta";

export const AtlasBeltT01PropsSchema = BaseTrialPropsSchema;
export type AtlasBeltT01Props = z.infer<typeof AtlasBeltT01PropsSchema>;

const kit = getStyleKit("_starter-blueprint");

/**
 * Trial t01 — Atlas Originals Lever Belt (24.00s / 1440f @ 60fps)
 * Style Kit: _starter-blueprint (dark CAD grid + light graph-paper Beat 5 contrast)
 */
export const AtlasBeltT01: React.FC<AtlasBeltT01Props> = ({
  showSafeZones = false,
}) => {
  const transitionTiming = linearTiming({
    durationInFrames: ATLAS_TRANSITION_FRAMES,
  });

  return (
    <AbsoluteFill>
      <TransitionSeries>
        <TransitionSeries.Sequence
          name="Beat 1 — Squat Hook"
          durationInFrames={ATLAS_TIMELINE[0].durationInFrames}
        >
          <Beat1HookScene kit={kit} mode="blueprint" />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={wipe({ direction: "from-left" })}
          timing={transitionTiming}
        />

        <TransitionSeries.Sequence
          name="Beat 2 — 45° Torso Mechanism"
          durationInFrames={ATLAS_TIMELINE[1].durationInFrames}
        >
          <Beat2TorsoScene kit={kit} mode="blueprint" />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={fade()}
          timing={transitionTiming}
        />

        <TransitionSeries.Sequence
          name="Beat 3 — Squat Telemetry"
          durationInFrames={ATLAS_TIMELINE[2].durationInFrames}
        >
          <Beat3TelemetryScene kit={kit} mode="blueprint" />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={wipe({ direction: "from-right" })}
          timing={transitionTiming}
        />

        <TransitionSeries.Sequence
          name="Beat 4 — Deadlift Compare"
          durationInFrames={ATLAS_TIMELINE[3].durationInFrames}
        >
          <Beat4DeadliftScene kit={kit} mode="blueprint" />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={fade()}
          timing={transitionTiming}
        />

        <TransitionSeries.Sequence
          name="Beat 5 — Deadlift Fit Tip"
          durationInFrames={ATLAS_TIMELINE[4].durationInFrames}
        >
          <Beat5TipScene kit={kit} mode="blueprint" />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={wipe({ direction: "from-bottom" })}
          timing={transitionTiming}
        />

        <TransitionSeries.Sequence
          name="Beat 6 — Real Product Reveal"
          durationInFrames={ATLAS_TIMELINE[5].durationInFrames}
        >
          <Beat6ProductScene kit={kit} mode="blueprint" />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={fade()}
          timing={transitionTiming}
        />

        <TransitionSeries.Sequence
          name="Beat 7 — End Card & CTA"
          durationInFrames={ATLAS_TIMELINE[6].durationInFrames}
        >
          <Beat7CtaScene kit={kit} mode="blueprint" />
        </TransitionSeries.Sequence>
      </TransitionSeries>

      <AudioRig cues={ATLAS_T01_SFX_CUES} />
      <SafeZoneGuide visible={showSafeZones} />
    </AbsoluteFill>
  );
};
