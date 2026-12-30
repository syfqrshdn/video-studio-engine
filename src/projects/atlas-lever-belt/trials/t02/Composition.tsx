import type React from "react";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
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
import { ATLAS_T02_SFX_CUES } from "./meta";

export const AtlasBeltT02PropsSchema = BaseTrialPropsSchema;
export type AtlasBeltT02Props = z.infer<typeof AtlasBeltT02PropsSchema>;

const kit = getStyleKit("_starter-minimal");

/**
 * Trial t02 — Atlas Originals Lever Belt (24.00s / 1440f @ 60fps)
 * Style Kit: _starter-minimal (clean high-contrast editorial layout)
 */
export const AtlasBeltT02: React.FC<AtlasBeltT02Props> = ({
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
          <Beat1HookScene kit={kit} mode="minimal" />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={slide({ direction: "from-bottom" })}
          timing={transitionTiming}
        />

        <TransitionSeries.Sequence
          name="Beat 2 — 45° Torso Mechanism"
          durationInFrames={ATLAS_TIMELINE[1].durationInFrames}
        >
          <Beat2TorsoScene kit={kit} mode="minimal" />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={fade()}
          timing={transitionTiming}
        />

        <TransitionSeries.Sequence
          name="Beat 3 — Squat Telemetry"
          durationInFrames={ATLAS_TIMELINE[2].durationInFrames}
        >
          <Beat3TelemetryScene kit={kit} mode="minimal" />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={slide({ direction: "from-right" })}
          timing={transitionTiming}
        />

        <TransitionSeries.Sequence
          name="Beat 4 — Deadlift Compare"
          durationInFrames={ATLAS_TIMELINE[3].durationInFrames}
        >
          <Beat4DeadliftScene kit={kit} mode="minimal" />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={fade()}
          timing={transitionTiming}
        />

        <TransitionSeries.Sequence
          name="Beat 5 — Deadlift Fit Tip"
          durationInFrames={ATLAS_TIMELINE[4].durationInFrames}
        >
          <Beat5TipScene kit={kit} mode="minimal" />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={slide({ direction: "from-bottom" })}
          timing={transitionTiming}
        />

        <TransitionSeries.Sequence
          name="Beat 6 — Real Product Reveal"
          durationInFrames={ATLAS_TIMELINE[5].durationInFrames}
        >
          <Beat6ProductScene kit={kit} mode="minimal" />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={fade()}
          timing={transitionTiming}
        />

        <TransitionSeries.Sequence
          name="Beat 7 — End Card & CTA"
          durationInFrames={ATLAS_TIMELINE[6].durationInFrames}
        >
          <Beat7CtaScene kit={kit} mode="minimal" />
        </TransitionSeries.Sequence>
      </TransitionSeries>

      <AudioRig cues={ATLAS_T02_SFX_CUES} />
      <SafeZoneGuide visible={showSafeZones} />
    </AbsoluteFill>
  );
};
