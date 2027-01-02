import { z } from "zod";

export const SCHEMA_VERSION = "1.0" as const;

export const VARIANT_KEYS = ["en_soft", "en_hard", "bm_soft", "bm_hard"] as const;
export type VariantKey = (typeof VARIANT_KEYS)[number];

export const RenderModeSchema = z.enum(["draft", "final"]);
export type RenderMode = z.infer<typeof RenderModeSchema>;

export const RenderTargetItemSchema = z.enum([
  "all",
  "en_soft",
  "en_hard",
  "bm_soft",
  "bm_hard",
]);
export type RenderTargetItem = z.infer<typeof RenderTargetItemSchema>;

export const ThemeIdSchema = z.enum([
  "dark_blueprint",
  "clean_light",
  "stealth_matte",
  "high_energy",
]);
export type ThemeId = z.infer<typeof ThemeIdSchema>;

export const MotionPresetSchema = z.enum([
  "sleek_tech",
  "punchy_tiktok",
  "clean_camera",
]);
export type MotionPreset = z.infer<typeof MotionPresetSchema>;

export const ClosingStyleSchema = z.enum([
  "seamless_loop",
  "angle_aware",
  "yellow_basket_cue",
]);
export type ClosingStyle = z.infer<typeof ClosingStyleSchema>;

export const SlideLayoutSchema = z.enum([
  "hero_hook",
  "callout_pointers",
  "comparison_split",
  "spec_pills",
  "outro",
  "stage_3d",
  "biomechanics_2d",
  "macro_inspect",
]);
export type SlideLayout = z.infer<typeof SlideLayoutSchema>;

export const Stage3DCameraPresetSchema = z.enum([
  "tilt_reveal",
  "orbit_gentle",
  "dolly_in",
]);
export type Stage3DCameraPreset = z.infer<typeof Stage3DCameraPresetSchema>;

export const Stage3DAvatarSchema = z.enum([
  "none",
  "wireframe_body",
  "wireframe_hand",
]);
export type Stage3DAvatar = z.infer<typeof Stage3DAvatarSchema>;

export const Stage3DAvatarPositionSchema = z.enum([
  "behind",
  "holding",
  "left",
  "right",
]);
export type Stage3DAvatarPosition = z.infer<typeof Stage3DAvatarPositionSchema>;

export const DEFAULT_STAGE_3D_CAMERA_PRESET: Stage3DCameraPreset = "tilt_reveal";
export const DEFAULT_STAGE_3D_DEPTH_STRENGTH = 0.35;
export const DEFAULT_STAGE_3D_AVATAR: Stage3DAvatar = "none";
export const DEFAULT_STAGE_3D_AVATAR_POSITION: Stage3DAvatarPosition = "behind";

export const RIG_JOINT_NAMES = [
  "spine",
  "neck",
  "shoulderL",
  "shoulderR",
  "elbowL",
  "elbowR",
  "wristL",
  "wristR",
  "hipL",
  "hipR",
  "kneeL",
  "kneeR",
] as const;
export type RigJointName = (typeof RIG_JOINT_NAMES)[number];

export const Vec3Schema = z.tuple([z.number(), z.number(), z.number()]);
export type Vec3 = z.infer<typeof Vec3Schema>;

/** Joint rotation in degrees: either `[rx, ry, rz]` Euler tuple or single primary-axis degree angle */
export const JointRotationInputSchema = z.union([Vec3Schema, z.number()]);
export type JointRotationInput = z.infer<typeof JointRotationInputSchema>;

export const RigJointPoseSchema = z
  .object({
    spine: JointRotationInputSchema.optional(),
    neck: JointRotationInputSchema.optional(),
    shoulderL: JointRotationInputSchema.optional(),
    shoulderR: JointRotationInputSchema.optional(),
    elbowL: JointRotationInputSchema.optional(),
    elbowR: JointRotationInputSchema.optional(),
    wristL: JointRotationInputSchema.optional(),
    wristR: JointRotationInputSchema.optional(),
    hipL: JointRotationInputSchema.optional(),
    hipR: JointRotationInputSchema.optional(),
    kneeL: JointRotationInputSchema.optional(),
    kneeR: JointRotationInputSchema.optional(),
  })
  .strict();
export type RigJointPose = z.infer<typeof RigJointPoseSchema>;

export const RigKeyframeSchema = z
  .object({
    t: z.number().min(0).max(1),
    joints: RigJointPoseSchema.default({}),
    loop: z.boolean().optional(),
  })
  .strict();
export type RigKeyframe = z.infer<typeof RigKeyframeSchema>;

export const HIGHLIGHT_ZONE_NAMES = [
  "tricep",
  "tricepL",
  "tricepR",
  "bicep",
  "bicepL",
  "bicepR",
  "lateral_delt",
  "lateral_deltL",
  "lateral_deltR",
  "shoulder",
  "shoulderL",
  "shoulderR",
  "wrist",
  "wristL",
  "wristR",
  "forearm",
  "forearmL",
  "forearmR",
  "core",
  "chest",
  "upper_back",
  "lower_back",
  "hip",
  "quad",
  "knee",
] as const;
export const HighlightZoneNameSchema = z.enum(HIGHLIGHT_ZONE_NAMES);
export type HighlightZoneName = z.infer<typeof HighlightZoneNameSchema>;

export const HighlightToneSchema = z.enum([
  "strain",
  "target",
  "aligned",
  "locked",
  "accent",
]);
export type HighlightTone = z.infer<typeof HighlightToneSchema>;

export const HighlightZoneObjectSchema = z
  .object({
    zone: HighlightZoneNameSchema,
    tone: HighlightToneSchema.optional(),
    color: z.string().min(3).max(40).optional(),
    intensity: z.number().min(0).max(2).optional(),
  })
  .strict();
export type HighlightZoneObject = z.infer<typeof HighlightZoneObjectSchema>;

export const HighlightZoneItemSchema = z.union([
  HighlightZoneNameSchema,
  HighlightZoneObjectSchema,
]);
export type HighlightZoneItem = z.infer<typeof HighlightZoneItemSchema>;

export const RigAnchorSchema = z.enum([
  "world",
  "spine",
  "neck",
  "waist",
  "shoulderL",
  "shoulderR",
  "elbowL",
  "elbowR",
  "wristL",
  "wristR",
  "handL",
  "handR",
  "hipL",
  "hipR",
  "kneeL",
  "kneeR",
]);
export type RigAnchor = z.infer<typeof RigAnchorSchema>;

export const Stage3DPropTypeSchema = z.enum([
  "cable",
  "bar",
  "box",
  "cylinder",
  "belt",
  "dangling_strap",
]);
export type Stage3DPropType = z.infer<typeof Stage3DPropTypeSchema>;

export const Stage3DPropSchema = z
  .object({
    type: Stage3DPropTypeSchema,
    anchor: RigAnchorSchema.default("world"),
    /** World-space pulley/origin coordinates for `cable`, or optional origin offset */
    from: Vec3Schema.optional(),
    /** Optional explicit world-space end coordinates (defaults to tracking `anchor`) */
    to: Vec3Schema.optional(),
    position: Vec3Schema.optional(),
    rotation: Vec3Schema.optional(),
    size: Vec3Schema.optional(),
    length: z.number().min(0.05).max(4).optional(),
    width: z.number().min(0.01).max(1).optional(),
    segments: z.number().int().min(3).max(24).optional(),
    damping: z.number().min(0.05).max(3.0).optional(),
    gravity: z.number().min(0.1).max(25).optional(),
    color: z.string().min(3).max(40).optional(),
    accent_color: z.string().min(3).max(40).optional(),
  })
  .strict();
export type Stage3DProp = z.infer<typeof Stage3DPropSchema>;

export const Stage3DSplitSideSchema = z
  .object({
    label: z.string().max(48).optional(),
    sublabel: z.string().max(64).optional(),
    bottom_label: z.string().max(64).optional(),
    tone: HighlightToneSchema.optional(),
    accent_color: z.string().min(3).max(40).optional(),
    avatar: Stage3DAvatarSchema.default("wireframe_body"),
    rig_keyframes: z.array(RigKeyframeSchema).max(32).optional(),
    highlight_zones: z.array(HighlightZoneItemSchema).max(16).optional(),
    props: z.array(Stage3DPropSchema).max(12).optional(),
  })
  .strict();
export type Stage3DSplitSide = z.infer<typeof Stage3DSplitSideSchema>;

export const Stage3DSplitComparisonSchema = z
  .object({
    enabled: z.boolean().default(true),
    left: Stage3DSplitSideSchema,
    right: Stage3DSplitSideSchema,
    divider_color: z.string().min(3).max(40).optional(),
  })
  .strict();
export type Stage3DSplitComparison = z.infer<typeof Stage3DSplitComparisonSchema>;

export const Stage3DModelFramingModeSchema = z.enum([
  "center_mass",
  "bounding_box",
]);
export type Stage3DModelFramingMode = z.infer<
  typeof Stage3DModelFramingModeSchema
>;

export const Stage3DModelConfigSchema = z
  .object({
    scale: z.number().min(0.05).max(10).optional(),
    position: Vec3Schema.optional(),
    rotation_deg: Vec3Schema.optional(),
    turntable_deg: z.number().min(-1440).max(1440).optional(),
    explode_strength: z.number().min(0).max(3).optional(),
    float_amp: z.number().min(0).max(1).optional(),
    env_intensity: z.number().min(0).max(5).optional(),
    focus_offset: Vec3Schema.optional(),
    framing_mode: Stage3DModelFramingModeSchema.optional(),
    macro_zoom: z.number().min(1).max(3.5).optional(),
  })
  .strict();
export type Stage3DModelConfig = z.infer<typeof Stage3DModelConfigSchema>;

export const NormalizedCropSchema = z
  .tuple([
    z.number().min(0).max(1),
    z.number().min(0).max(1),
    z.number().gt(0).max(1),
    z.number().gt(0).max(1),
  ])
  .refine(([x, y, w, h]) => x + w <= 1.0001 && y + h <= 1.0001, {
    message: "crop [x, y, w, h] must stay within normalized [0, 1] image bounds",
  });
export type NormalizedCrop = z.infer<typeof NormalizedCropSchema>;

export const BiomechanicsViewSchema = z.enum(["side_arm", "front_3_4"]);
export type BiomechanicsView = z.infer<typeof BiomechanicsViewSchema>;

export const BiomechanicsMuscleSchema = z.enum([
  "tricep",
  "lateral_delt",
  "bicep",
  "forearm",
  "core",
]);
export type BiomechanicsMuscle = z.infer<typeof BiomechanicsMuscleSchema>;

export const BiomechanicsKeyframeSchema = z
  .object({
    t: z.number().min(0).max(1),
    shoulder_deg: z.number().min(-180).max(180),
    elbow_deg: z.number().min(-30).max(160),
    loop: z.boolean().optional(),
  })
  .strict();
export type BiomechanicsKeyframe = z.infer<typeof BiomechanicsKeyframeSchema>;

export const BiomechanicsCableSchema = z
  .object({
    pulley: z.tuple([z.number(), z.number()]),
    attach: z.enum(["wrist_cuff", "hand"]).default("wrist_cuff"),
  })
  .strict();
export type BiomechanicsCable = z.infer<typeof BiomechanicsCableSchema>;

export const BiomechanicsStrapSchema = z
  .object({
    enabled: z.boolean().default(true),
    length: z.number().min(20).max(300).optional(),
  })
  .strict();
export type BiomechanicsStrap = z.infer<typeof BiomechanicsStrapSchema>;

export const BiomechanicsTelemetryKindSchema = z.enum([
  "wrist",
  "advantage",
  "info",
]);
export type BiomechanicsTelemetryKind = z.infer<
  typeof BiomechanicsTelemetryKindSchema
>;

export const BiomechanicsTelemetryObjectSchema = z
  .object({
    wrist_badge: z.string().max(64).optional(),
    advantage_badge: z.string().max(64).optional(),
  })
  .strict();
export type BiomechanicsTelemetryObject = z.infer<
  typeof BiomechanicsTelemetryObjectSchema
>;

export const BiomechanicsTelemetryEntrySchema = z.union([
  z.string().min(1).max(64),
  z
    .object({
      label: z.string().min(1).max(64),
      kind: BiomechanicsTelemetryKindSchema.optional(),
    })
    .strict(),
  BiomechanicsTelemetryObjectSchema,
]);
export type BiomechanicsTelemetryEntry = z.infer<
  typeof BiomechanicsTelemetryEntrySchema
>;

export const BiomechanicsTelemetrySchema = z.union([
  z.array(BiomechanicsTelemetryEntrySchema).max(2),
  BiomechanicsTelemetryObjectSchema,
]);
export type BiomechanicsTelemetry = z.infer<typeof BiomechanicsTelemetrySchema>;

export const Biomechanics2DConfigSchema = z
  .object({
    view: BiomechanicsViewSchema.default("side_arm"),
    keyframes: z.array(BiomechanicsKeyframeSchema).max(32).default([]),
    highlight_muscle: BiomechanicsMuscleSchema.default("tricep"),
    highlight_color: z.string().min(3).max(40).optional(),
    cable: BiomechanicsCableSchema.optional(),
    dangling_strap: BiomechanicsStrapSchema.optional(),
    telemetry: BiomechanicsTelemetrySchema.optional(),
  })
  .strict();
export type Biomechanics2DConfig = z.infer<typeof Biomechanics2DConfigSchema>;

export const MacroInspectItemSchema = z
  .object({
    image: z.string().min(1),
    auto_trim_screenshot: z.boolean().optional(),
    crop: NormalizedCropSchema.optional(),
    title: z.string().min(1).max(56),
    detail: z.string().min(1).max(110),
    badge: z.string().max(40).optional(),
  })
  .strict();
export type MacroInspectItem = z.infer<typeof MacroInspectItemSchema>;

export const OutroSizingCardSchema = z
  .object({
    graphic: z.enum(["wrist_measure", "waist_measure", "none"]).default("wrist_measure"),
    range_label: z.string().max(48).optional(),
    range_value: z.string().max(48).optional(),
    fit_note: z.string().max(80).optional(),
  })
  .strict();
export type OutroSizingCard = z.infer<typeof OutroSizingCardSchema>;

export const GridZoneSchema = z.enum([
  "top-left",
  "top-center",
  "top-right",
  "mid-left",
  "center",
  "mid-right",
  "bottom-left",
  "bottom-center",
  "bottom-right",
]);
export type GridZone = z.infer<typeof GridZoneSchema>;

export const SfxPresetSchema = z.enum([
  "sub_hit",
  "metallic_snap",
  "ui_tick",
  "whoosh",
  "riser",
  "chime",
  "none",
]);
export type SfxPreset = z.infer<typeof SfxPresetSchema>;

export const ThemeOverridesSchema = z
  .object({
    bg_color: z.string().min(3).max(40).optional(),
    surface_color: z.string().min(3).max(40).optional(),
    accent_color: z.string().min(3).max(40).optional(),
    text_primary: z.string().min(3).max(40).optional(),
    text_secondary: z.string().min(3).max(40).optional(),
    font_display: z.string().min(1).max(120).optional(),
    font_body: z.string().min(1).max(120).optional(),
    card_opacity: z.number().min(0).max(1).optional(),
    card_radius: z.number().min(0).max(48).optional(),
    line_width: z.number().min(0.5).max(8).optional(),
  })
  .strict();
export type ThemeOverrides = z.infer<typeof ThemeOverridesSchema>;

export const DepthConfigSchema = z
  .object({
    parallax_strength: z.number().min(0).max(1).default(0.45),
    light_sweep_angle: z.number().min(-180).max(180).default(28),
    depth_text_opacity: z.number().min(0).max(1).default(0.24),
    cutout_feather: z.number().min(0).max(8).default(1.5),
  })
  .strict();
export type DepthConfig = z.infer<typeof DepthConfigSchema>;

export const CinemaFxSchema = z
  .object({
    tilt_3d: z.boolean().optional(),
    light_sweep: z.boolean().optional(),
    rack_focus: z.boolean().optional(),
    micro_shake: z.boolean().optional(),
    whip_cut: z.boolean().optional(),
  })
  .strict();
export type CinemaFxConfig = z.infer<typeof CinemaFxSchema>;

export type ResolvedCinemaFx = {
  readonly tilt_3d: boolean;
  readonly light_sweep: boolean;
  readonly rack_focus: boolean;
  readonly micro_shake: boolean;
  readonly whip_cut: boolean;
};

export const SlideSfxSchema = z
  .object({
    enter: SfxPresetSchema.optional(),
    accent: SfxPresetSchema.optional(),
    exit: SfxPresetSchema.optional(),
  })
  .strict();
export type SlideSfx = z.infer<typeof SlideSfxSchema>;

export const CalloutItemSchema = z
  .object({
    zone: GridZoneSchema,
    label: z.string().min(1).max(48),
    sublabel: z.string().max(64).optional(),
  })
  .strict();
export type CalloutItem = z.infer<typeof CalloutItemSchema>;

export const ComparisonCopySchema = z
  .object({
    left_title: z.string().min(1).max(32),
    left_specs: z.array(z.string().min(1).max(48)).min(1).max(5),
    right_title: z.string().min(1).max(32),
    right_specs: z.array(z.string().min(1).max(48)).min(1).max(5),
  })
  .strict();
export type ComparisonCopy = z.infer<typeof ComparisonCopySchema>;

export const VariantCopySchema = z
  .object({
    headline: z.string().max(80).optional(),
    h1: z.string().max(80).optional(),
    subheadline: z.string().max(110).optional(),
    sub: z.string().max(110).optional(),
    depth_text: z.string().max(32).optional(),
    badge: z.string().max(40).optional(),
    cta_label: z.string().max(64).optional(),
    promo_pill: z.string().max(48).optional(),
    callouts: z.array(CalloutItemSchema).max(4).optional(),
    comparison: ComparisonCopySchema.optional(),
    spec_pills: z.array(z.string().min(1).max(48)).max(5).optional(),
  })
  .strict();
export type VariantCopy = z.infer<typeof VariantCopySchema>;

export const SlideCopyMapSchema = z
  .object({
    en_soft: VariantCopySchema,
    en_hard: VariantCopySchema,
    bm_soft: VariantCopySchema,
    bm_hard: VariantCopySchema,
  })
  .strict();
export type SlideCopyMap = z.infer<typeof SlideCopyMapSchema>;

const VIDEO_CLIP_LAYOUTS: ReadonlySet<SlideLayout> = new Set([
  "hero_hook",
  "callout_pointers",
  "comparison_split",
  "spec_pills",
  "outro",
]);

const BaseSlideSchema = z
  .object({
    id: z.string().min(1).max(64),
    type: z.literal("stage_3d").optional(),
    image: z.string(),
    video: z.string().optional(),
    duration_sec: z.number().min(0.5).max(15).default(3.0),
    layout: SlideLayoutSchema,
    depth_layer: z.boolean().default(true),
    auto_studio: z.boolean().default(false),
    depth_config: DepthConfigSchema.default({
      parallax_strength: 0.45,
      light_sweep_angle: 28,
      depth_text_opacity: 0.24,
      cutout_feather: 1.5,
    }),
    cinema_fx: CinemaFxSchema.optional(),
    sfx: SlideSfxSchema.default({}),
    // Optional Python auto-prep directives (run before cutouts/depth/render)
    auto_trim_screenshot: z.boolean().optional(),
    crop: NormalizedCropSchema.optional(),
    // Optional A/B hook headlines (typically set on Slide 1 for multi-MP4 hook batching)
    hooks: z.array(z.string().min(1).max(80)).min(1).max(12).optional(),
    // Optional 2.5D/3D staging fields (used when type/layout === "stage_3d")
    camera_preset: Stage3DCameraPresetSchema.optional(),
    depth_strength: z.number().min(0).max(0.8).optional(),
    avatar: Stage3DAvatarSchema.optional(),
    avatar_position: Stage3DAvatarPositionSchema.optional(),
    rig_keyframes: z.array(RigKeyframeSchema).max(32).optional(),
    highlight_zones: z.array(HighlightZoneItemSchema).max(16).optional(),
    props: z.array(Stage3DPropSchema).max(12).optional(),
    split_comparison: Stage3DSplitComparisonSchema.optional(),
    model_glb: z.string().optional(),
    model_config: Stage3DModelConfigSchema.optional(),
    // Optional 2D SVG anatomical biomechanics rig config (used when layout === "biomechanics_2d")
    biomechanics_config: Biomechanics2DConfigSchema.optional(),
    // Optional 2.5D macro detail inspection cards (used when layout === "macro_inspect")
    macro_items: z.array(MacroInspectItemSchema).max(6).optional(),
    // Optional clean native dark-mode outro sizing graphic config (used when layout === "outro")
    outro_card: OutroSizingCardSchema.optional(),
    // Concise optional slide-level copy fallbacks
    badge: z.string().max(40).optional(),
    h1: z.string().max(80).optional(),
    sub: z.string().max(110).optional(),
    copy: SlideCopyMapSchema,
  })
  .strict()
  .superRefine((slide, ctx) => {
    const isStage3D = slide.type === "stage_3d" || slide.layout === "stage_3d";
    const isBiomechanics2D = slide.layout === "biomechanics_2d";
    const isMacroInspect = slide.layout === "macro_inspect";
    const isOutro = slide.layout === "outro";

    if (isMacroInspect && (!slide.macro_items || slide.macro_items.length === 0)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["macro_items"],
        message: "macro_inspect layout requires at least 1 item in macro_items",
      });
    }

    const hasVideo = Boolean(slide.video?.trim());
    if (hasVideo && !VIDEO_CLIP_LAYOUTS.has(slide.layout)) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["video"],
        message:
          "video clip slides are supported on hero_hook, callout_pointers, comparison_split, spec_pills, and outro layouts",
      });
    }

    const hasModelGlb = Boolean(slide.model_glb?.trim());
    const allowsImageless3D =
      isStage3D &&
      (hasModelGlb ||
        Boolean(slide.split_comparison?.enabled) ||
        (slide.avatar !== undefined && slide.avatar !== "none"));
    const allowsImagelessVideo = hasVideo && VIDEO_CLIP_LAYOUTS.has(slide.layout);
    const allowsImageless =
      allowsImageless3D ||
      allowsImagelessVideo ||
      isBiomechanics2D ||
      isMacroInspect ||
      isOutro;

    if (!allowsImageless && slide.image.trim().length === 0) {
      ctx.addIssue({
        code: z.ZodIssueCode.custom,
        path: ["image"],
        message:
          "image path is required unless slide uses video, layout is biomechanics_2d, macro_inspect, outro, or stage_3d with model_glb, an avatar, or split_comparison",
      });
    }
  });

function buildSharedCopyMapFromTopLevel(
  obj: Record<string, unknown>,
): Record<VariantKey, Record<string, unknown>> {
  const sharedCopy: Record<string, unknown> = {};
  if (typeof obj.badge === "string") sharedCopy.badge = obj.badge;
  if (typeof obj.h1 === "string") sharedCopy.headline = obj.h1;
  if (typeof obj.sub === "string") sharedCopy.subheadline = obj.sub;
  return {
    en_soft: { ...sharedCopy },
    en_hard: { ...sharedCopy },
    bm_soft: { ...sharedCopy },
    bm_hard: { ...sharedCopy },
  };
}

function normalizeSlideInput(raw: unknown): unknown {
  if (!raw || typeof raw !== "object" || Array.isArray(raw)) {
    return raw;
  }
  const obj = raw as Record<string, unknown>;
  const isStage3D = obj.type === "stage_3d" || obj.layout === "stage_3d";
  const isBiomechanics2D = obj.layout === "biomechanics_2d";
  const isMacroInspect = obj.layout === "macro_inspect";
  const isOutro = obj.layout === "outro";
  const hasVideo = typeof obj.video === "string" && obj.video.trim().length > 0;

  if (!isStage3D && !isBiomechanics2D && !isMacroInspect && !isOutro && !hasVideo) {
    return raw;
  }

  const normalized: Record<string, unknown> = { ...obj };

  if (isStage3D) {
    normalized.type = "stage_3d";
    normalized.layout = obj.layout ?? "stage_3d";
    normalized.image = typeof obj.image === "string" ? obj.image : "";
    normalized.camera_preset = obj.camera_preset ?? DEFAULT_STAGE_3D_CAMERA_PRESET;
    normalized.depth_strength = obj.depth_strength ?? DEFAULT_STAGE_3D_DEPTH_STRENGTH;
    normalized.avatar = obj.avatar ?? DEFAULT_STAGE_3D_AVATAR;
    normalized.avatar_position = obj.avatar_position ?? DEFAULT_STAGE_3D_AVATAR_POSITION;
    if (
      obj.depth_layer === undefined &&
      typeof obj.model_glb === "string" &&
      obj.model_glb.trim().length > 0
    ) {
      normalized.depth_layer = false;
    }
  } else if (isBiomechanics2D || isMacroInspect) {
    normalized.image = typeof obj.image === "string" ? obj.image : "";
    if (obj.depth_layer === undefined) {
      normalized.depth_layer = false;
    }
  } else if (isOutro) {
    normalized.image = typeof obj.image === "string" ? obj.image : "";
    if (
      obj.depth_layer === undefined &&
      (hasVideo ||
        (typeof normalized.image === "string" &&
          normalized.image.trim().length === 0))
    ) {
      normalized.depth_layer = false;
    }
  } else if (hasVideo) {
    normalized.image = typeof obj.image === "string" ? obj.image : "";
    if (obj.depth_layer === undefined) {
      normalized.depth_layer = false;
    }
  }

  if (obj.copy === undefined) {
    normalized.copy = buildSharedCopyMapFromTopLevel(obj);
  }

  return normalized;
}

export const SlideSchema = z.preprocess(normalizeSlideInput, BaseSlideSchema);
export type SlideConfig = z.infer<typeof SlideSchema>;

export type ResolvedStage3DConfig = {
  readonly camera_preset: Stage3DCameraPreset;
  readonly depth_strength: number;
  readonly avatar: Stage3DAvatar;
  readonly avatar_position: Stage3DAvatarPosition;
};

export const ResolutionSchema = z
  .object({
    width: z.number().int().min(360).max(2160),
    height: z.number().int().min(640).max(3840),
  })
  .strict();
export type ResolutionConfig = z.infer<typeof ResolutionSchema>;

export const ProjectSchema = z
  .object({
    schema_version: z.literal(SCHEMA_VERSION),
    product_slug: z
      .string()
      .min(1)
      .max(64)
      .regex(/^[a-z0-9][a-z0-9-_]*$/, {
        message: "product_slug must be lowercase alphanumeric with hyphens or underscores",
      }),
    product_name: z.string().min(1).max(80),
    render_mode: RenderModeSchema.default("final"),
    render_targets: z.array(RenderTargetItemSchema).min(1).default(["all"]),
    theme: ThemeIdSchema.default("dark_blueprint"),
    theme_overrides: ThemeOverridesSchema.optional(),
    motion_preset: MotionPresetSchema.default("sleek_tech"),
    closing_style: ClosingStyleSchema.default("seamless_loop"),
    fps: z.union([z.literal(30), z.literal(60)]).optional(),
    resolution: ResolutionSchema.optional(),
    slides: z.array(SlideSchema).min(1).max(20),
  })
  .strict();

export type ProjectConfig = z.infer<typeof ProjectSchema>;

export type RenderSpecs = {
  readonly mode: RenderMode;
  readonly fps: 30 | 60;
  readonly width: number;
  readonly height: number;
};

/**
 * Resolves effective FPS & resolution based on render_mode (or CI override).
 * - draft: 720x1280 @ 30fps
 * - final: 1080x1920 @ 60fps
 */
export function resolveRenderSpecs(
  project: ProjectConfig,
  modeOverride?: RenderMode,
): RenderSpecs {
  const mode: RenderMode = modeOverride ?? project.render_mode;
  if (mode === "draft") {
    return {
      mode: "draft",
      fps: 30,
      width: 720,
      height: 1280,
    };
  }
  return {
    mode: "final",
    fps: project.fps ?? 60,
    width: project.resolution?.width ?? 1080,
    height: project.resolution?.height ?? 1920,
  };
}

/**
 * Expands `render_targets` into a deterministic deduplicated list of VariantKey values.
 */
export function expandRenderTargets(
  targets: readonly RenderTargetItem[],
): VariantKey[] {
  if (targets.includes("all")) {
    return [...VARIANT_KEYS];
  }
  const seen = new Set<VariantKey>();
  const ordered: VariantKey[] = [];
  for (const key of VARIANT_KEYS) {
    if (targets.includes(key) && !seen.has(key)) {
      seen.add(key);
      ordered.push(key);
    }
  }
  return ordered;
}

/**
 * Resolves per-slide cinema_fx flags honoring `motion_preset === "clean_camera"`,
 * which disables all procedural FX by default unless explicitly overridden per slide.
 */
export function resolveSlideCinemaFx(
  slide: SlideConfig,
  motionPreset: MotionPreset,
): ResolvedCinemaFx {
  const presetDefaults: ResolvedCinemaFx =
    motionPreset === "clean_camera"
      ? {
          tilt_3d: false,
          light_sweep: false,
          rack_focus: false,
          micro_shake: false,
          whip_cut: false,
        }
      : motionPreset === "punchy_tiktok"
        ? {
            tilt_3d: true,
            light_sweep: true,
            rack_focus: true,
            micro_shake: true,
            whip_cut: true,
          }
        : {
            // sleek_tech
            tilt_3d: true,
            light_sweep: true,
            rack_focus: true,
            micro_shake: false,
            whip_cut: false,
          };

  const overrides = slide.cinema_fx;
  if (!overrides) {
    return presetDefaults;
  }

  return {
    tilt_3d: overrides.tilt_3d ?? presetDefaults.tilt_3d,
    light_sweep: overrides.light_sweep ?? presetDefaults.light_sweep,
    rack_focus: overrides.rack_focus ?? presetDefaults.rack_focus,
    micro_shake: overrides.micro_shake ?? presetDefaults.micro_shake,
    whip_cut: overrides.whip_cut ?? presetDefaults.whip_cut,
  };
}

/**
 * Computes total duration in frames for a project at a given FPS.
 */
export function computeTotalDurationInFrames(
  slides: readonly SlideConfig[],
  fps: number,
): number {
  return slides.reduce(
    (sum, s) => sum + Math.max(1, Math.round(s.duration_sec * fps)),
    0,
  );
}

/**
 * Returns whether a slide is a 2.5D/3D `stage_3d` slide.
 */
export function isStage3DSlide(
  slide: Pick<SlideConfig, "layout" | "type">,
): boolean {
  return slide.type === "stage_3d" || slide.layout === "stage_3d";
}

/**
 * Returns whether a slide is a 2D SVG anatomical biomechanics rig slide.
 */
export function isBiomechanics2DSlide(
  slide: Pick<SlideConfig, "layout">,
): boolean {
  return slide.layout === "biomechanics_2d";
}

/**
 * Returns whether a slide is a 2.5D macro detail inspection slide.
 */
export function isMacroInspectSlide(
  slide: Pick<SlideConfig, "layout">,
): boolean {
  return slide.layout === "macro_inspect";
}

/**
 * Returns whether any slide requires BiRefNet foreground cutout generation.
 */
export function projectNeedsCutouts(project: ProjectConfig): boolean {
  return project.slides.some(
    (s) =>
      !isBiomechanics2DSlide(s) &&
      !isMacroInspectSlide(s) &&
      !s.model_glb?.trim() &&
      !s.video?.trim() &&
      (s.depth_layer || s.auto_studio) &&
      s.image.trim().length > 0,
  );
}

/**
 * Returns whether any slide requires Depth Anything V2 depth map generation (`stage_3d` with source image).
 */
export function projectNeedsDepthMaps(project: ProjectConfig): boolean {
  return project.slides.some(
    (s) =>
      isStage3DSlide(s) &&
      !s.model_glb?.trim() &&
      !s.video?.trim() &&
      s.image.trim().length > 0 &&
      !s.split_comparison?.enabled,
  );
}

/**
 * Returns whether any slide or `macro_items` entry requests Python auto-prep
 * (`auto_trim_screenshot` or normalized `crop`).
 */
export function projectNeedsAssetPrep(project: ProjectConfig): boolean {
  return project.slides.some((s) => {
    const slideNeedsPrep =
      (Boolean(s.auto_trim_screenshot) || Boolean(s.crop)) &&
      s.image.trim().length > 0;
    if (slideNeedsPrep) return true;
    return (
      s.macro_items?.some(
        (item) =>
          (Boolean(item.auto_trim_screenshot) || Boolean(item.crop)) &&
          item.image.trim().length > 0,
      ) ?? false
    );
  });
}

/**
 * Extracts optional A/B hook headlines declared on Slide 1.
 */
export function extractProjectHooks(project: ProjectConfig): readonly string[] {
  const first = project.slides[0];
  if (!first?.hooks || first.hooks.length === 0) {
    return [];
  }
  return first.hooks.map((h) => h.trim()).filter((h) => h.length > 0);
}

/**
 * Returns a copy of `project` with Slide 1's headline overridden by `hooks[hookIndex]`.
 */
export function applyHookToProject(
  project: ProjectConfig,
  hookIndex: number,
): ProjectConfig {
  const hooks = extractProjectHooks(project);
  if (hooks.length === 0) {
    return project;
  }
  if (!Number.isInteger(hookIndex) || hookIndex < 0 || hookIndex >= hooks.length) {
    throw new Error(
      `Invalid hookIndex=${hookIndex}. Slide 1 defines ${hooks.length} hook(s).`,
    );
  }
  const hookHeadline = hooks[hookIndex];
  const first = project.slides[0];
  const updatedFirst: SlideConfig = {
    ...first,
    h1: first.h1 !== undefined ? hookHeadline : first.h1,
    copy: {
      en_soft: { ...first.copy.en_soft, headline: hookHeadline },
      en_hard: { ...first.copy.en_hard, headline: hookHeadline },
      bm_soft: { ...first.copy.bm_soft, headline: hookHeadline },
      bm_hard: { ...first.copy.bm_hard, headline: hookHeadline },
    },
  };
  return {
    ...project,
    slides: [updatedFirst, ...project.slides.slice(1)],
  };
}

/**
 * Resolves effective `stage_3d` settings with safe defaults and clamped depth_strength (0.0..0.8).
 */
export function resolveStage3DConfig(slide: SlideConfig): ResolvedStage3DConfig {
  const rawDepth = slide.depth_strength ?? DEFAULT_STAGE_3D_DEPTH_STRENGTH;
  const clampedDepth = Math.max(0, Math.min(0.8, rawDepth));
  return {
    camera_preset: slide.camera_preset ?? DEFAULT_STAGE_3D_CAMERA_PRESET,
    depth_strength: clampedDepth,
    avatar: slide.avatar ?? DEFAULT_STAGE_3D_AVATAR,
    avatar_position: slide.avatar_position ?? DEFAULT_STAGE_3D_AVATAR_POSITION,
  };
}

/**
 * Parses and validates raw JSON against ProjectSchema v1.
 */
export function validateProjectJson(raw: unknown): ProjectConfig {
  return ProjectSchema.parse(raw);
}

/**
 * Creates a clean starter project.json v1 template for Studio "New Product".
 */
export function createStarterProject(
  slug: string,
  productName: string,
): ProjectConfig {
  return ProjectSchema.parse({
    schema_version: "1.0",
    product_slug: slug,
    product_name: productName,
    render_mode: "final",
    render_targets: ["all"],
    theme: "dark_blueprint",
    motion_preset: "sleek_tech",
    closing_style: "angle_aware",
    slides: [
      {
        id: "slide-01-hook",
        image: "keyframes/01-hero.png",
        duration_sec: 2.8,
        layout: "hero_hook",
        depth_layer: true,
        auto_studio: false,
        sfx: { enter: "sub_hit", accent: "none", exit: "whoosh" },
        copy: {
          en_soft: {
            badge: "REAL DETAIL",
            headline: "BUILT FOR HEAVY SETS.",
            subheadline: "Zero flex. Instant lock.",
            depth_text: "PRO SPEC",
          },
          en_hard: {
            badge: "RESTOCK LIVE",
            headline: "STOP LOSING BRACE.",
            subheadline: "Lock in under 1 second.",
            depth_text: "UPGRADE",
          },
          bm_soft: {
            badge: "BUTIRAN SEBENAR",
            headline: "DIREKA UNTUK ANGKATAN BERAT.",
            subheadline: "Kukuh. Kunci pantas.",
            depth_text: "SPESIFIKASI",
          },
          bm_hard: {
            badge: "STOK TERHAD",
            headline: "JANGAN BIAR CORE LONGGAR.",
            subheadline: "Kunci ketat dalam 1 saat.",
            depth_text: "NAIK TARAF",
          },
        },
      },
      {
        id: "slide-02-callouts",
        image: "keyframes/02-detail.png",
        duration_sec: 3.0,
        layout: "callout_pointers",
        depth_layer: true,
        auto_studio: false,
        sfx: { enter: "metallic_snap", accent: "ui_tick", exit: "whoosh" },
        copy: {
          en_soft: {
            badge: "ENGINEERING",
            headline: "PRECISION HARDWARE",
            depth_text: "DETAIL",
            callouts: [
              { zone: "top-left", label: "MATTE LEVER", sublabel: "1-second quick release" },
              { zone: "bottom-right", label: "SUEDE GRIP", sublabel: "Zero slip under load" },
            ],
          },
          en_hard: {
            badge: "NO COMPROMISE",
            headline: "LOCKED IN EVERY REP",
            depth_text: "LOCKED",
            callouts: [
              { zone: "top-left", label: "STEEL LEVER", sublabel: "Instant tight lock" },
              { zone: "bottom-right", label: "THICK SUEDE", sublabel: "Built to last years" },
            ],
          },
          bm_soft: {
            badge: "KEJURUTERAAN",
            headline: "PERKAKASAN TEPAT",
            depth_text: "BUTIRAN",
            callouts: [
              { zone: "top-left", label: "TUAS MATTE", sublabel: "Lepas pantas 1 saat" },
              { zone: "bottom-right", label: "SUEDE CENGKAM", sublabel: "Tidak licin" },
            ],
          },
          bm_hard: {
            badge: "TIADA KOMPROMI",
            headline: "KUNCI KETAT SETIAP REP",
            depth_text: "KUKUH",
            callouts: [
              { zone: "top-left", label: "TUAS KELULI", sublabel: "Kunci pantas 1 saat" },
              { zone: "bottom-right", label: "SUEDE TEBAL", sublabel: "Tahan bertahun" },
            ],
          },
        },
      },
      {
        id: "slide-03-outro",
        image: "keyframes/03-outro.png",
        duration_sec: 2.8,
        layout: "outro",
        depth_layer: true,
        auto_studio: false,
        sfx: { enter: "riser", accent: "chime", exit: "none" },
        copy: {
          en_soft: {
            badge: "SIZE GUIDE",
            headline: "MEASURE AT BELLY BUTTON",
            subheadline: "See full sizing chart below",
            depth_text: "READY",
            cta_label: "Check sizing & specs",
          },
          en_hard: {
            badge: "LIMITED STOCK",
            headline: "GRAB YOURS TODAY",
            subheadline: "Fast shipping · Ready stock",
            depth_text: "SHOP NOW",
            cta_label: "Tap Yellow Basket",
            promo_pill: "FREE GEAR BAG INCLUDED",
          },
          bm_soft: {
            badge: "PANDUAN SAIZ",
            headline: "UKUR DI PARAS PUSAT",
            subheadline: "Lihat carta saiz penuh di bawah",
            depth_text: "SEDIA",
            cta_label: "Semak saiz & spesifikasi",
          },
          bm_hard: {
            badge: "STOK TERHAD",
            headline: "DAPATKAN HARI INI",
            subheadline: "Penghantaran pantas · Stok sedia",
            depth_text: "BELI",
            cta_label: "Tekan Beg Kuning",
            promo_pill: "PERCUMA BEG GEAR",
          },
        },
      },
    ],
  });
}

// CLI JSON validator entry (browser-safe dynamic Node imports)
const isNodeCli =
  typeof process !== "undefined" &&
  Boolean(process.versions?.node) &&
  typeof process.argv?.[1] === "string" &&
  process.argv[1].replace(/\\/g, "/").endsWith("src/schema/projectSchema.ts");

if (isNodeCli) {
  (async () => {
    const fsModuleName = "node:fs";
    const pathModuleName = "node:path";
    const fsMod = (await import(/* @vite-ignore */ fsModuleName)) as typeof import("node:fs");
    const pathMod = (await import(/* @vite-ignore */ pathModuleName)) as typeof import("node:path");

    const targetPath = process.argv[2];
    if (!targetPath) {
      console.error("Usage: npm run validate:project -- <path/to/project.json>");
      process.exit(1);
    }

    const resolved = pathMod.resolve(targetPath);
    if (!fsMod.existsSync(resolved)) {
      console.error(`File not found: ${resolved}`);
      process.exit(1);
    }

    const rawText = fsMod.readFileSync(resolved, "utf-8");
    const parsed = validateProjectJson(JSON.parse(rawText));
    const variants = expandRenderTargets(parsed.render_targets);
    const specs = resolveRenderSpecs(parsed);
    console.log(
      `✓ Valid project.json v${parsed.schema_version}: ${parsed.product_slug} (${parsed.slides.length} slides, ${specs.width}x${specs.height}@${specs.fps}fps, variants=[${variants.join(", ")}])`,
    );
  })().catch((err: unknown) => {
    console.error("✖ project.json validation failed:");
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  });
}
