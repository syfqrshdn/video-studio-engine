import type React from "react";
import { z } from "zod";

/**
 * Mandatory base props schema extended by every trial composition.
 * Guarantees 1-tap safe-zone audit rendering across the entire studio.
 */
export const BaseTrialPropsSchema = z.object({
  showSafeZones: z.boolean(),
});

export type BaseTrialProps = z.infer<typeof BaseTrialPropsSchema>;

/**
 * Evidence-first, zero-VO copy contract shared across trials of a product.
 * Enforces concise scannable copy legible on a 6.1" iPhone screen.
 */
export const ProofBeatSchema = z.object({
  id: z.string().min(1),
  eyebrow: z.string().min(1).max(32),
  headline: z.string().min(1).max(64),
  calloutLabel: z.string().min(1).max(48),
  calloutValue: z.string().min(1).max(36),
  metricValue: z.string().min(1).max(20),
  metricLabel: z.string().min(1).max(40),
});

export const CopySchema = z.object({
  productName: z.string().min(1).max(48),
  categoryTag: z.string().min(1).max(32),
  hook: z.object({
    eyebrow: z.string().min(1).max(36),
    headline: z.string().min(1).max(72),
    highlightWord: z.string().min(1).max(32).optional(),
    subline: z.string().min(1).max(64),
  }),
  proofBeats: z.array(ProofBeatSchema).min(1).max(6),
  comparison: z
    .object({
      leftLabel: z.string().min(1).max(28),
      rightLabel: z.string().min(1).max(28),
      verdictBadge: z.string().min(1).max(32),
    })
    .optional(),
  cta: z.object({
    headline: z.string().min(1).max(56),
    subline: z.string().min(1).max(64),
    pillText: z.string().min(1).max(64),
  }),
});

export type ProofBeat = z.infer<typeof ProofBeatSchema>;
export type CopyData = z.infer<typeof CopySchema>;

/**
 * Built-in @remotion/sfx fallback preset identifiers.
 */
export type SfxPresetId =
  | "whoosh"
  | "whip"
  | "pageTurn"
  | "uiSwitch"
  | "mouseClick"
  | "shutterModern"
  | "ding";

/**
 * Frame-accurate sound effect cue consumed by AudioRig.
 */
export type SfxCue = {
  readonly id: string;
  readonly fromFrame: number;
  /** Optional relative path inside public/, e.g. "projects/_template/sfx/pop.wav" */
  readonly assetPath?: string;
  /** Fallback @remotion/sfx preset used when assetPath is omitted or missing */
  readonly fallbackPreset?: SfxPresetId;
  readonly volume?: number;
  readonly playbackRate?: number;
  readonly durationInFrames?: number;
};

/**
 * Optional ambient bed track config for AudioRig.
 */
export type AmbientBedConfig = {
  readonly assetPath?: string;
  readonly volume?: number;
  readonly fadeInFrames?: number;
  readonly fadeOutFrames?: number;
  readonly loop?: boolean;
};

/**
 * Metadata record for a non-destructive trial composition.
 */
export type TrialMeta = {
  readonly trialId: string;
  readonly compositionId: string;
  readonly projectSlug: string;
  readonly styleKitId: string;
  readonly hypothesis: string;
  readonly fps: number;
  readonly durationInFrames: number;
  readonly aiDisclosureRequired: boolean;
};

/**
 * Neutral slot styling overrides passed from an active StyleKit into MediaStage
 * so src/engine/ remains 100% theme-free.
 */
export type MediaSlotTheme = {
  readonly surface: string;
  readonly border: string;
  readonly textPrimary: string;
  readonly textSecondary: string;
  readonly accent: string;
  readonly fontFamily: string;
  readonly monoFontFamily: string;
  readonly borderRadius?: number;
};

/**
 * Media slot specification for product cutouts, keyframes, or video clips.
 */
export type MediaSlotSpec = {
  /** Relative path under public/, e.g. "projects/_template/product/hero.png" */
  readonly assetPath?: string;
  readonly kind: "image" | "video";
  readonly slotLabel: string;
  readonly hint?: string;
  readonly scaleRange?: readonly [number, number];
  readonly panX?: readonly [number, number];
  readonly panY?: readonly [number, number];
};

/**
 * Theme tokens exposed by every pluggable Style Kit.
 */
export type StyleTokens = {
  readonly canvasBackground: string;
  readonly surface: string;
  readonly surfaceAlt: string;
  readonly border: string;
  readonly textPrimary: string;
  readonly textSecondary: string;
  readonly accent: string;
  readonly accentContrast: string;
  readonly displayFont: string;
  readonly bodyFont: string;
  readonly monoFont: string;
  readonly radius: number;
};

export type BackdropProps = {
  readonly variant?: "hook" | "proof" | "cta";
};

export type HeadlineCardProps = {
  readonly eyebrow?: string;
  readonly headline: string;
  readonly highlightWord?: string;
  readonly subline?: string;
};

export type CalloutOverlayProps = {
  readonly label: string;
  readonly value: string;
  readonly anchor?: "left" | "right";
  readonly delayFrames?: number;
};

export type MetricBadgeProps = {
  readonly value: string;
  readonly label: string;
  readonly accentLabel?: string;
};

export type CtaCardProps = {
  readonly headline: string;
  readonly subline: string;
  readonly pillText: string;
};

export type ComparisonFrameProps = {
  readonly leftLabel: string;
  readonly rightLabel: string;
  readonly verdictBadge: string;
  readonly leftSlot: React.ReactNode;
  readonly rightSlot: React.ReactNode;
};

/**
 * Pluggable Style Kit contract.
 * All visual UI lives in src/styles/<kit-id>/ implementing this interface.
 */
export type StyleKit = {
  readonly id: string;
  readonly displayName: string;
  readonly summary: string;
  readonly recommendedFor: readonly string[];
  readonly tokens: StyleTokens;
  readonly components: {
    readonly Backdrop: React.FC<BackdropProps>;
    readonly HeadlineCard: React.FC<HeadlineCardProps>;
    readonly CalloutOverlay: React.FC<CalloutOverlayProps>;
    readonly MetricBadge: React.FC<MetricBadgeProps>;
    readonly CtaCard: React.FC<CtaCardProps>;
    readonly ComparisonFrame?: React.FC<ComparisonFrameProps>;
  };
};

/* ============================================================================
 * Data-Driven Universal 3D Product Video Machine Schema (project.json)
 * ========================================================================== */

export const UniversalThemeIdSchema = z.enum([
  "cad-blueprint",
  "luxury-dark",
  "clean-studio",
  "warm-lifestyle",
]);
export type UniversalThemeId = z.infer<typeof UniversalThemeIdSchema>;

export const UniversalCameraPresetSchema = z.enum([
  "hero-orbit",
  "macro-push",
  "side-sweep",
  "split-compare",
]);
export type UniversalCameraPreset = z.infer<typeof UniversalCameraPresetSchema>;

export const UniversalHighlightZoneSchema = z.enum([
  "core",
  "back",
  "knees",
  "shoulders",
]);
export type UniversalHighlightZone = z.infer<typeof UniversalHighlightZoneSchema>;

export const WireframeCompareModeSchema = z.enum(["single", "split-compare"]);
export type WireframeCompareMode = z.infer<typeof WireframeCompareModeSchema>;

export const UniversalWireframeHumanSchema = z.object({
  fbxFile: z.string().min(1),
  compareMode: WireframeCompareModeSchema.optional(),
  highlightZone: UniversalHighlightZoneSchema.optional(),
  highlightColor: z.string().min(4).max(24).optional(),
  leftLabel: z.string().min(1).max(24).optional(),
  rightLabel: z.string().min(1).max(24).optional(),
  leftPlaybackRate: z.number().positive().max(3).optional(),
  rightPlaybackRate: z.number().positive().max(3).optional(),
  startSec: z.number().min(0).optional(),
  endSec: z.number().positive().optional(),
});
export type UniversalWireframeHumanConfig = z.infer<
  typeof UniversalWireframeHumanSchema
>;

export const UniversalBeatSchema = z
  .object({
    startSec: z.number().min(0),
    endSec: z.number().positive(),
    headline: z.string().min(1).max(72),
    subtext: z.string().max(80).optional(),
    callouts: z.array(z.string().min(1).max(64)).max(4).optional(),
    cameraPreset: UniversalCameraPresetSchema,
    /** Real 1-to-1 asset path under public/projects/<slug>/ (optional on wireframeHuman-only beats) */
    asset: z.string().min(1).optional(),
    /** Optional ordered list of real 1-to-1 multi-angle cutouts to sequence within this beat */
    assets: z.array(z.string().min(1)).min(1).max(6).optional(),
    /** Optional per-angle labels matching `assets` (e.g. ["FRONT", "CRIMSON SUEDE", "BACK BRANDING"]) */
    assetLabels: z.array(z.string().min(1).max(36)).max(6).optional(),
    /** Optional second 1-to-1 asset for side-by-side or sequenced product beats */
    compareAsset: z.string().min(1).optional(),
    /** Layout when both asset and compareAsset are set: side-by-side (default) or 50/50 sequence */
    dualLayout: z.enum(["side-by-side", "sequence"]).optional(),
    /** Optional labels for split-compare beats (e.g. ["BELTLESS", "BELTED"]) */
    compareLabels: z.tuple([z.string(), z.string()]).optional(),
    /** Optional per-beat wireframe human (single or split-compare) */
    wireframeHuman: UniversalWireframeHumanSchema.optional(),
  })
  .refine((b) => b.endSec > b.startSec, {
    message: "Beat endSec must be greater than startSec",
  });

export type UniversalBeat = z.infer<typeof UniversalBeatSchema>;

export const UniversalProjectSchema = z.object({
  slug: z.string().min(1),
  durationSeconds: z.number().min(15).max(30),
  theme: UniversalThemeIdSchema,
  /** Optional hex accent override (otherwise uses the theme's signature accent) */
  accentColor: z.string().min(4).max(24).optional(),
  audio: z
    .object({
      bgm: z.string().optional(),
      sfx: z.boolean().optional(),
    })
    .optional(),
  hookClip: z
    .object({
      file: z.string().min(1),
      durationSec: z.number().positive().max(10),
    })
    .optional(),
  wireframeHuman: UniversalWireframeHumanSchema.optional(),
  beats: z.array(UniversalBeatSchema).min(1),
});

export type UniversalProjectConfig = z.infer<typeof UniversalProjectSchema>;

export const UniversalVideoPropsSchema = z.object({
  projectSlug: z.string().min(1),
  showSafeZones: z.boolean(),
  projectConfig: UniversalProjectSchema.optional(),
});

export type UniversalVideoProps = z.infer<typeof UniversalVideoPropsSchema>;

