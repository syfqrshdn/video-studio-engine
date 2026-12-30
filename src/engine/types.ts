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
  calloutLabel: z.string().min(1).max(28),
  calloutValue: z.string().min(1).max(28),
  metricValue: z.string().min(1).max(20),
  metricLabel: z.string().min(1).max(32),
});

export const CopySchema = z.object({
  productName: z.string().min(1).max(48),
  categoryTag: z.string().min(1).max(28),
  hook: z.object({
    eyebrow: z.string().min(1).max(32),
    headline: z.string().min(1).max(64),
    highlightWord: z.string().min(1).max(24).optional(),
    subline: z.string().min(1).max(56),
  }),
  proofBeats: z.array(ProofBeatSchema).min(1).max(6),
  comparison: z
    .object({
      leftLabel: z.string().min(1).max(24),
      rightLabel: z.string().min(1).max(24),
      verdictBadge: z.string().min(1).max(28),
    })
    .optional(),
  cta: z.object({
    headline: z.string().min(1).max(56),
    subline: z.string().min(1).max(56),
    pillText: z.string().min(1).max(32),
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
