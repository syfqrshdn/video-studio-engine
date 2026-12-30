import { z } from "zod";
import { CopySchema, type CopyData } from "../../engine/types";

/**
 * Product-specific 7-beat typed copy contract for Atlas Originals Lever Belt.
 * Shared identically by AtlasBeltT01 (_starter-blueprint) and AtlasBeltT02 (_starter-minimal)
 * to enable clean iPhone A/B UI comparison.
 */
export const AtlasLeverBeltCopySchema = z.object({
  base: CopySchema,
  beat1Hook: z.object({
    subTag: z.string().min(1),
    headline: z.string().min(1),
    highlightWord: z.string().min(1),
    pillBefore: z.string().min(1),
    pillAfter: z.string().min(1),
  }),
  beat2Torso: z.object({
    eyebrow: z.string().min(1),
    headlineFirst: z.string().min(1),
    headlineSecond: z.string().min(1),
    highlightSecond: z.string().min(1),
    calloutValue: z.string().min(1),
    calloutCitation: z.string().min(1),
  }),
  beat3Telemetry: z.object({
    eyebrow: z.string().min(1),
    headline: z.string().min(1),
    gauge1Value: z.string().min(1),
    gauge1Label: z.string().min(1),
    gauge1Citation: z.string().min(1),
    gauge1Fill: z.number().min(0).max(1),
    gauge2Value: z.string().min(1),
    gauge2Label: z.string().min(1),
    gauge2Citation: z.string().min(1),
    gauge2Fill: z.number().min(0).max(1),
    footerNote: z.string().min(1),
  }),
  beat4Deadlift: z.object({
    eyebrow: z.string().min(1),
    headline: z.string().min(1),
    highlightWord: z.string().min(1),
    calloutBeforeTitle: z.string().min(1),
    calloutBeforeBody: z.string().min(1),
    calloutAfterTitle: z.string().min(1),
    calloutAfterBody: z.string().min(1),
  }),
  beat5Tip: z.object({
    eyebrow: z.string().min(1),
    headline: z.string().min(1),
    highlightWord: z.string().min(1),
    option10Title: z.string().min(1),
    option10Detail: z.string().min(1),
    option13Title: z.string().min(1),
    option13Detail: z.string().min(1),
  }),
  beat6Product: z.object({
    eyebrow: z.string().min(1),
    headline: z.string().min(1),
    highlightWord: z.string().min(1),
    variant10Badge: z.string().min(1),
    variant10Sub: z.string().min(1),
    variant13Badge: z.string().min(1),
    variant13Sub: z.string().min(1),
    specCallouts: z.tuple([z.string(), z.string(), z.string()]),
  }),
  beat7Cta: z.object({
    eyebrow: z.string().min(1),
    headline: z.string().min(1),
    badges: z.tuple([z.string(), z.string(), z.string()]),
    ctaPill: z.string().min(1),
    subNote: z.string().min(1),
  }),
});

export type AtlasLeverBeltCopy = z.infer<typeof AtlasLeverBeltCopySchema>;

export const ATLAS_BASE_COPY: CopyData = CopySchema.parse({
  productName: "Atlas Originals Lever Belt",
  categoryTag: "SQUAT + DEADLIFT BREAKDOWN",
  hook: {
    eyebrow: "SQUAT + DEADLIFT BREAKDOWN",
    headline: "Same lift. Completely different brace.",
    highlightWord: "different brace.",
    subline: "BELTLESS vs BELTED biomechanics",
  },
  proofBeats: [
    {
      id: "iap-wall",
      eyebrow: "360° RIGID WALL",
      headline: "It gives your core a 360° rigid wall.",
      calloutLabel: "Harman et al. · Lander et al.",
      calloutValue: "+15–40% IAP",
      metricValue: "+6–9%",
      metricLabel: "Concentric Bar Speed",
    },
    {
      id: "deadlift-leverage",
      eyebrow: "DEADLIFT MECHANICS",
      headline: "On deadlifts, leverage hits harder.",
      calloutLabel: "BELTED",
      calloutValue: "Stiffer trunk off floor",
      metricValue: "~5–15%",
      metricLabel: "Top-End Load Output",
    },
  ],
  comparison: {
    leftLabel: "10MM = MORE FLEX",
    rightLabel: "13MM = MAX STIFFNESS",
    verdictBadge: "1-SECOND LEVER LOCK",
  },
  cta: {
    headline: "Atlas Originals Lever Belt",
    subline: "MAP Approved · GPA Compliant · Free Gear Bag",
    pillText: "Measure at belly button · Check yellow basket",
  },
});

export const ATLAS_COPY: AtlasLeverBeltCopy = AtlasLeverBeltCopySchema.parse({
  base: ATLAS_BASE_COPY,
  beat1Hook: {
    subTag: "SQUAT + DEADLIFT BREAKDOWN",
    headline: "Same lift. Completely different brace.",
    highlightWord: "different brace.",
    pillBefore: "BELTLESS",
    pillAfter: "BELTED",
  },
  beat2Torso: {
    eyebrow: "45° TORSO MECHANISM",
    headlineFirst: "A belt doesn't 'hold your back.'",
    headlineSecond: "It gives your core a 360° rigid wall.",
    highlightSecond: "360° rigid wall.",
    calloutValue: "+15–40% IAP",
    calloutCitation: "Harman et al. · Lander et al.",
  },
  beat3Telemetry: {
    eyebrow: "SQUAT TELEMETRY",
    headline: "Faster reps. Heavier top sets.",
    gauge1Value: "+6–9%",
    gauge1Label: "Concentric Bar Speed",
    gauge1Citation: "Zink et al.",
    gauge1Fill: 0.78,
    gauge2Value: "~5–15%",
    gauge2Label: "Top-End Load Output",
    gauge2Citation: "Belted max-effort output",
    gauge2Fill: 0.88,
    footerNote: "Core activation stays high.",
  },
  beat4Deadlift: {
    eyebrow: "DEADLIFT COMPARE",
    headline: "On deadlifts, leverage hits harder.",
    highlightWord: "leverage",
    calloutBeforeTitle: "BELTLESS",
    calloutBeforeBody: "softer brace",
    calloutAfterTitle: "BELTED",
    calloutAfterBody: "stiffer trunk off the floor",
  },
  beat5Tip: {
    eyebrow: "DEADLIFT FIT TIP",
    headline: "Wear slightly higher so it doesn't pinch hips.",
    highlightWord: "slightly higher",
    option10Title: "10MM = MORE FLEX",
    option10Detail: "Black suede · Crimson red interior",
    option13Title: "13MM = MAX STIFFNESS",
    option13Detail: "All-black · Slate-grey interior",
  },
  beat6Product: {
    eyebrow: "REAL PRODUCT REVEAL",
    headline: "Consistent tightness. Zero prong struggle.",
    highlightWord: "Zero prong struggle.",
    variant10Badge: "10MM · CRIMSON SUEDE",
    variant10Sub: "Black suede exterior · Crimson red interior",
    variant13Badge: "13MM · SLATE SUEDE",
    variant13Sub: "All-black exterior · Slate-grey interior",
    specCallouts: [
      "10CM UNIFORM WIDTH",
      "SUEDE LEATHER",
      "1-SECOND LEVER LOCK",
    ],
  },
  beat7Cta: {
    eyebrow: "READY TO BRACE",
    headline: "Atlas Originals Lever Belt",
    badges: ["MAP APPROVED", "GPA COMPLIANT", "FREE GEAR BAG"],
    ctaPill: "Measure at belly button · Check yellow basket",
    subNote: "10mm Crimson Suede & 13mm Slate Suede · Matte Black Lever",
  },
});
