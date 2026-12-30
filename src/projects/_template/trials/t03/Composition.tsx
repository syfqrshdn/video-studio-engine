import type React from "react";
import { TransitionSeries, linearTiming } from "@remotion/transitions";
import { fade } from "@remotion/transitions/fade";
import { AbsoluteFill } from "remotion";
import type { z } from "zod";
import { AudioRig } from "../../../../engine/AudioRig";
import { Product3DStage } from "../../../../engine/Product3DStage";
import { SafeFrame, SafeZoneGuide } from "../../../../engine/SafeZoneGuide";
import { BaseTrialPropsSchema } from "../../../../engine/types";
import { getStyleKit } from "../../../../styles/registry";
import { T03_SFX_CUES, T03_TIMELINE } from "./meta";

export const Template3DPropsSchema = BaseTrialPropsSchema;
export type Template3DProps = z.infer<typeof Template3DPropsSchema>;

const kit = getStyleKit("_starter-blueprint");
const { HeadlineCard, MetricBadge, CtaCard } = kit.components;

/**
 * 1-to-1 real product cutout used for the 3D WebGL smoke test
 * (auto-switches to .glb if any model is dropped into public/projects/_template/models/).
 */
const SMOKE_CUTOUT = "projects/atlas-lever-belt/product/belt-10mm-red.png";

const Hero3DScene: React.FC = () => (
  <AbsoluteFill>
    <Product3DStage
      projectSlug="_template"
      cutoutPath={SMOKE_CUTOUT}
      backgroundColor="#07101F"
      accentColor="#38BDF8"
      secondaryAccentColor="#EF4444"
      cameraMotion="orbit"
      showCalloutAccents
      targetSize={2.7}
    />

    <SafeFrame padding={16} style={{ justifyContent: "space-between" }}>
      <HeadlineCard
        eyebrow="3D WEBGL SMOKE TEST"
        headline="1-to-1 Product Stage Ready"
        highlightWord="1-to-1 Product"
        subline="Deterministic @remotion/three · 60fps ANGLE"
      />

      <MetricBadge
        value="3D"
        accentLabel="STRICT 1-TO-1 MODE"
        label="Real .glb Scan or 2.5D .png Cutout"
      />
    </SafeFrame>
  </AbsoluteFill>
);

const Cta3DScene: React.FC = () => (
  <AbsoluteFill>
    <Product3DStage
      projectSlug="_template"
      cutoutPath={SMOKE_CUTOUT}
      backgroundColor="#07101F"
      accentColor="#38BDF8"
      secondaryAccentColor="#EF4444"
      cameraMotion="push-in"
      showCalloutAccents={false}
      targetSize={2.45}
    />

    <SafeFrame padding={16} style={{ justifyContent: "space-between" }}>
      <MetricBadge
        value="60fps"
        accentLabel="HEADLESS CI VERIFIED"
        label="Zero Fake Primitives · Safe Zone Locked"
      />

      <CtaCard
        headline="Drop .glb or .png Into Inbox"
        subline="Product3DStage scales and lights any product 1-to-1."
        pillText="3D STUDIO LIVE"
      />
    </SafeFrame>
  </AbsoluteFill>
);

/**
 * 5.0-second (300 frames @ 60fps) WebGL 3D Smoke Test Composition.
 */
export const Template3D: React.FC<Template3DProps> = ({
  showSafeZones = false,
}) => {
  return (
    <AbsoluteFill>
      <TransitionSeries>
        <TransitionSeries.Sequence
          name="3D Orbit Reveal"
          durationInFrames={T03_TIMELINE[0].durationInFrames}
        >
          <Hero3DScene />
        </TransitionSeries.Sequence>

        <TransitionSeries.Transition
          presentation={fade()}
          timing={linearTiming({
            durationInFrames: T03_TIMELINE[0].transitionAfterFrames ?? 15,
          })}
        />

        <TransitionSeries.Sequence
          name="3D Hero Push-In CTA"
          durationInFrames={T03_TIMELINE[1].durationInFrames}
        >
          <Cta3DScene />
        </TransitionSeries.Sequence>
      </TransitionSeries>

      <AudioRig cues={T03_SFX_CUES} />
      <SafeZoneGuide visible={showSafeZones} />
    </AbsoluteFill>
  );
};
