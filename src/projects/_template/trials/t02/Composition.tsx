import type React from "react";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { slide } from "@remotion/transitions/slide";
import { AbsoluteFill } from "remotion";
import type { z } from "zod";
import { AudioRig } from "../../../../engine/AudioRig";
import { MediaStage } from "../../../../engine/MediaStage";
import { SafeFrame, SafeZoneGuide } from "../../../../engine/SafeZoneGuide";
import { BaseTrialPropsSchema } from "../../../../engine/types";
import { getStyleKit, toMediaSlotTheme } from "../../../../styles/registry";
import { TEMPLATE_COPY } from "../../copy";
import { T02_SFX_CUES, T02_TIMELINE } from "./meta";

export const TemplateT02PropsSchema = BaseTrialPropsSchema;
export type TemplateT02Props = z.infer<typeof TemplateT02PropsSchema>;

const kit = getStyleKit("_starter-minimal");
const slotTheme = toMediaSlotTheme(kit);
const { Backdrop, HeadlineCard, CalloutOverlay, MetricBadge, CtaCard } =
  kit.components;

const HookScene: React.FC = () => (
  <AbsoluteFill>
    <Backdrop variant="hook" />
    <SafeFrame padding={16} style={{ justifyContent: "space-between", gap: 22 }}>
      <HeadlineCard
        eyebrow={TEMPLATE_COPY.hook.eyebrow}
        headline={TEMPLATE_COPY.hook.headline}
        highlightWord={TEMPLATE_COPY.hook.highlightWord}
        subline={TEMPLATE_COPY.hook.subline}
      />

      <MediaStage
        theme={slotTheme}
        height={640}
        spec={{
          assetPath: "projects/_template/product/hero-cutout.png",
          kind: "image",
          slotLabel: "HERO PRODUCT CUTOUT",
          hint: "Same copy, completely swapped warm-editorial Style Kit",
          scaleRange: [0.98, 1.04],
        }}
      />

      <MetricBadge
        value="t02"
        accentLabel={kit.id}
        label={kit.displayName}
      />
    </SafeFrame>
  </AbsoluteFill>
);

const ProofScene: React.FC = () => {
  const beat = TEMPLATE_COPY.proofBeats[0];
  return (
    <AbsoluteFill>
      <Backdrop variant="proof" />
      <SafeFrame padding={16} style={{ justifyContent: "space-between", gap: 18 }}>
        <HeadlineCard eyebrow={beat.eyebrow} headline={beat.headline} />

        <MediaStage
          theme={slotTheme}
          height={480}
          spec={{
            assetPath: "projects/_template/keyframes/proof-closeup.png",
            kind: "image",
            slotLabel: "PROOF KEYFRAME SLOT",
            hint: "Editorial comparison still with zero cutout distortion",
            scaleRange: [1, 1.06],
          }}
        />

        <CalloutOverlay
          label={beat.calloutLabel}
          value={beat.calloutValue}
          anchor="right"
          delayFrames={8}
        />

        <MetricBadge
          value={beat.metricValue}
          accentLabel={TEMPLATE_COPY.categoryTag}
          label={beat.metricLabel}
        />
      </SafeFrame>
    </AbsoluteFill>
  );
};

const CtaScene: React.FC = () => (
  <AbsoluteFill>
    <Backdrop variant="cta" />
    <SafeFrame padding={16} style={{ justifyContent: "center", gap: 28 }}>
      <CtaCard
        headline={TEMPLATE_COPY.cta.headline}
        subline={TEMPLATE_COPY.cta.subline}
        pillText={TEMPLATE_COPY.cta.pillText}
      />
      <MetricBadge
        value="9:16"
        accentLabel="TIKTOK SAFE VERIFIED"
        label="847×1228 Safe Frame · Instant iPhone Playback"
      />
    </SafeFrame>
  </AbsoluteFill>
);

export const TemplateT02: React.FC<TemplateT02Props> = ({ showSafeZones }) => {
  return (
    <AbsoluteFill>
      <TransitionSeries>
        <TransitionSeries.Sequence
          name="Hook"
          durationInFrames={T02_TIMELINE[0].durationInFrames}
        >
          <HookScene />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={slide({ direction: "from-bottom" })}
          timing={linearTiming({
            durationInFrames: T02_TIMELINE[0].transitionAfterFrames ?? 15,
          })}
        />

        <TransitionSeries.Sequence
          name="Proof"
          durationInFrames={T02_TIMELINE[1].durationInFrames}
        >
          <ProofScene />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({
            durationInFrames: T02_TIMELINE[1].transitionAfterFrames ?? 15,
          })}
        />

        <TransitionSeries.Sequence
          name="CTA"
          durationInFrames={T02_TIMELINE[2].durationInFrames}
        >
          <CtaScene />
        </TransitionSeries.Sequence>
      </TransitionSeries>

      <AudioRig cues={T02_SFX_CUES} />
      <SafeZoneGuide visible={showSafeZones} />
    </AbsoluteFill>
  );
};
