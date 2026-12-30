import { CopySchema, type CopyData } from "../../engine/types";

/**
 * Shared copy for the _template multi-UI smoke test.
 * Both TemplateT01 (_starter-blueprint) and TemplateT02 (_starter-minimal)
 * consume this exact object to prove hot-swappable UI Style Kits.
 */
export const TEMPLATE_COPY: CopyData = CopySchema.parse({
  productName: "Studio Smoke Test Kit",
  categoryTag: "SYSTEM CHECK // 60FPS",
  hook: {
    eyebrow: "SAFE ZONE READY",
    headline: "Swap Any Visual Style In Seconds",
    highlightWord: "Visual Style",
    subline: "Zero engine edits · 1080×1920 @ 60fps",
  },
  proofBeats: [
    {
      id: "proof-01",
      eyebrow: "MODULAR PROOF",
      headline: "One Script Renders Multiple UIs",
      calloutLabel: "SAFE BOX",
      calloutValue: "847 × 1228 px",
      metricValue: "60fps",
      metricLabel: "Exact TransitionSeries Math",
    },
  ],
  comparison: {
    leftLabel: "RAW CUT",
    rightLabel: "STYLED KIT",
    verdictBadge: "1-TAP CLOUD RENDER",
  },
  cta: {
    headline: "Ready For Your First Product",
    subline: "Branch t01 & t02, review audit sheet on iPhone.",
    pillText: "RUN WORKFLOW",
  },
});
