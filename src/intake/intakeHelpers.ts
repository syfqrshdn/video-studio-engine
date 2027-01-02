import {
  validateProjectJson,
  type ProjectConfig,
  type SlideLayout,
} from "../schema/projectSchema";

export const DEFAULT_FAST_MODEL = "gemini-3.5-flash-lite";
export const DEFAULT_PRO_MODEL = "gemini-helium";
export const STAGE1_FALLBACK_MODELS: readonly string[] = [
  "gemini-3.5-flash-lite",
  "gemini-helium",
];
export const STAGE2_FALLBACK_MODELS: readonly string[] = [
  "gemini-helium",
  "gemini-3.8-flash",
  "gemini-3.5-flash-lite",
];
export const MIN_ANGLE_COUNT = 3;
export const MAX_ANGLE_COUNT = 5;
export const DEFAULT_ANGLE_COUNT = 3;

export const OPTION2_ALLOWED_LAYOUTS: readonly SlideLayout[] = [
  "hero_hook",
  "callout_pointers",
  "comparison_split",
  "spec_pills",
  "outro",
];

export type AngleBlueprint = {
  readonly id: string;
  readonly filename: string;
  readonly title: string;
  readonly focus: string;
  readonly layoutSequence: readonly SlideLayout[];
};

export const ANGLE_BLUEPRINTS: readonly AngleBlueprint[] = [
  {
    id: "01-hook-problem",
    filename: "01-hook-problem.json",
    title: "Problem → Solution Hook",
    focus:
      "Lead with the buyer's real daily frustration, prove how this product fixes it cleanly with verified specs, and close with a crisp yellow-basket CTA.",
    layoutSequence: ["hero_hook", "callout_pointers", "spec_pills", "outro"],
  },
  {
    id: "02-macro-detail",
    filename: "02-macro-detail.json",
    title: "Macro Build & Hardware Detail",
    focus:
      "Highlight tangible craftsmanship, materials, stitching, hardware finish, and real tactile durability using close-up callouts and spec pills.",
    layoutSequence: ["hero_hook", "callout_pointers", "spec_pills", "outro"],
  },
  {
    id: "03-comparison-value",
    filename: "03-comparison-value.json",
    title: "Comparison & Value Proof",
    focus:
      "Contrast standard/cheap alternatives against this product's verified specs using a clean comparison_split card, then reinforce value and fit.",
    layoutSequence: ["hero_hook", "comparison_split", "spec_pills", "outro"],
  },
  {
    id: "04-spec-breakdown",
    filename: "04-spec-breakdown.json",
    title: "Rapid-Fire Spec & Fit Breakdown",
    focus:
      "Deliver a punchy, high-retention spec sheet walk-through for detail-oriented shoppers comparing options before checkout.",
    layoutSequence: ["hero_hook", "spec_pills", "callout_pointers", "outro"],
  },
  {
    id: "05-review-pros",
    filename: "05-review-pros.json",
    title: "Verified Buyer Pros & Daily Use",
    focus:
      "Center on real verified strengths from buyer notes/specs, showing practical everyday reliability with zero hype or unverified claims.",
    layoutSequence: ["hero_hook", "callout_pointers", "comparison_split", "outro"],
  },
];

export type ParsedIntakeIssue = {
  readonly slug: string;
  readonly productName: string;
  readonly sourceUrl: string;
  readonly angleCount: number;
  readonly imageUrls: readonly string[];
  readonly notes: string;
};

export type ExtractedProductFacts = {
  readonly product_summary: string;
  readonly locked_specs: readonly string[];
  readonly verified_pros: readonly string[];
  readonly stripped_risky_claims: readonly string[];
  readonly image_notes: ReadonlyArray<{
    readonly image: string;
    readonly best_use: string;
    readonly visible_details: string;
  }>;
  readonly target_audience: string;
  readonly sizing_note?: string;
};

export type AngleCaptionMeta = {
  readonly angle_id: string;
  readonly angle_title: string;
  readonly config_path: string;
  readonly caption_en: string;
  readonly caption_bm: string;
  readonly hashtags: readonly string[];
  readonly sound_vibe: string;
};

export type ValidateOrRepairResult = {
  readonly project: ProjectConfig;
  readonly attempts: number;
  readonly repaired: boolean;
};

/**
 * Converts arbitrary product title text into a valid `ProjectSchema` `product_slug`.
 */
export function slugifyProductName(input: string): string {
  const cleaned = input
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 64)
    .replace(/-+$/g, "");
  return cleaned.length > 0 ? cleaned : "product-intake";
}

/**
 * Clamps angle count strictly within [3, 5] (defaulting to 3).
 */
export function normalizeAngleCount(raw: unknown): number {
  const n = typeof raw === "number" ? raw : Number(String(raw ?? "").trim());
  if (!Number.isFinite(n) || n <= 0) {
    return DEFAULT_ANGLE_COUNT;
  }
  return Math.max(MIN_ANGLE_COUNT, Math.min(MAX_ANGLE_COUNT, Math.round(n)));
}

function isLikelyImageUrl(url: string): boolean {
  const lower = url.toLowerCase();
  if (
    lower.includes("github.com/user-attachments/assets/") ||
    lower.includes("user-images.githubusercontent.com/") ||
    lower.includes("private-user-images.githubusercontent.com/")
  ) {
    return true;
  }
  return /\.(png|jpe?g|webp|gif)(\?|#|$)/i.test(lower);
}

/**
 * Extracts deduplicated embedded image URLs from GitHub Issue markdown/HTML body.
 */
export function extractImageUrlsFromIssueBody(body: string): string[] {
  const found: string[] = [];
  const seen = new Set<string>();

  const pushUrl = (raw: string) => {
    const cleaned = raw.trim().replace(/[)>.,;]+$/, "");
    if (!/^https?:\/\//i.test(cleaned)) return;
    if (!seen.has(cleaned)) {
      seen.add(cleaned);
      found.push(cleaned);
    }
  };

  // 1. Markdown images: ![alt](https://...)
  const mdImgRe = /!\[[^\]]*\]\((https?:\/\/[^\s)]+)\)/gi;
  for (const match of body.matchAll(mdImgRe)) {
    if (match[1]) pushUrl(match[1]);
  }

  // 2. HTML <img ... src="https://...">
  const htmlImgRe = /<img\b[^>]*\bsrc=["'](https?:\/\/[^"']+)["'][^>]*>/gi;
  for (const match of body.matchAll(htmlImgRe)) {
    if (match[1]) pushUrl(match[1]);
  }

  // 3. Bare GitHub attachment / image URLs
  const bareUrlRe = /https?:\/\/[^\s<>)"']+/gi;
  for (const match of body.matchAll(bareUrlRe)) {
    const candidate = match[0];
    if (candidate && isLikelyImageUrl(candidate)) {
      pushUrl(candidate);
    }
  }

  return found;
}

function extractLabeledField(body: string, labels: readonly string[]): string {
  for (const label of labels) {
    // Matches `**Label:** value`, `**Label**: value`, `Label: value`, or GitHub issue form `### Label\n\nvalue`
    const inlineRe = new RegExp(
      `^[ \\t]*(?:[-*][ \\t]+)?(?:\\*\\*)?${label}(?:\\*\\*)?[ \\t]*:[ \\t]*(?:\\*\\*[ \\t]*)?(.+)$`,
      "im",
    );
    const inlineMatch = body.match(inlineRe);
    if (inlineMatch?.[1]?.trim()) {
      return inlineMatch[1].trim().replace(/^\*\*|\*\*$/g, "").trim();
    }

    const headingRe = new RegExp(
      `^#{2,4}[ \\t]*${label}[ \\t]*\\r?\\n+([^\\r\\n#]+)`,
      "im",
    );
    const headingMatch = body.match(headingRe);
    if (headingMatch?.[1]?.trim()) {
      const val = headingMatch[1].trim();
      if (val.toLowerCase() !== "_no response_") {
        return val;
      }
    }
  }
  return "";
}

/**
 * Parses a GitHub Issue title + markdown body into structured intake parameters.
 */
export function parseIntakeIssue(
  issueTitle: string,
  issueBody: string,
  angleCountOverride?: number,
): ParsedIntakeIssue {
  const safeBody = issueBody ?? "";
  const cleanedTitle = (issueTitle ?? "")
    .replace(/^\s*(?:\[(?:intake|product|new product|video)\]\s*)+/i, "")
    .replace(/^\s*(?:intake|product)\s*:\s*/i, "")
    .trim();

  const explicitName = extractLabeledField(safeBody, [
    "Product Name",
    "Product",
    "Name",
  ]);
  const productName = (explicitName || cleanedTitle || "Untitled Product").slice(
    0,
    80,
  );

  const explicitSlug = extractLabeledField(safeBody, [
    "Product Slug",
    "Slug",
  ]);
  const slug = slugifyProductName(explicitSlug || productName);

  const imageUrls = extractImageUrlsFromIssueBody(safeBody);
  const imageSet = new Set(imageUrls);

  let sourceUrl = extractLabeledField(safeBody, [
    "Source URL",
    "Product URL",
    "Product Link",
    "URL",
    "Link",
  ]);
  // Unwrap markdown link `[text](https://...)` if present
  const mdLinkMatch = sourceUrl.match(/\((https?:\/\/[^\s)]+)\)/i);
  if (mdLinkMatch?.[1]) {
    sourceUrl = mdLinkMatch[1];
  }
  if (!/^https?:\/\//i.test(sourceUrl)) {
    const bareUrls = safeBody.match(/https?:\/\/[^\s<>)"']+/gi) ?? [];
    const firstNonImage = bareUrls.find((u) => {
      const trimmed = u.trim().replace(/[)>.,;]+$/, "");
      return !imageSet.has(trimmed) && !isLikelyImageUrl(trimmed);
    });
    sourceUrl = firstNonImage ? firstNonImage.replace(/[)>.,;]+$/, "") : "";
  }

  const explicitAngleRaw = extractLabeledField(safeBody, [
    "Angle Count",
    "Angles",
  ]);
  const angleCount =
    angleCountOverride !== undefined
      ? normalizeAngleCount(angleCountOverride)
      : normalizeAngleCount(explicitAngleRaw || DEFAULT_ANGLE_COUNT);

  // Strip raw image markdown/HTML tags from notes so Gemini focuses on textual specs & review pros
  const notes = safeBody
    .replace(/!\[[^\]]*\]\(https?:\/\/[^\s)]+\)/gi, "")
    .replace(/<img\b[^>]*>/gi, "")
    .replace(/\n{3,}/g, "\n\n")
    .trim();

  return {
    slug,
    productName,
    sourceUrl,
    angleCount,
    imageUrls,
    notes,
  };
}

/**
 * Extracts a JSON object from raw LLM output (handles ```json fences or surrounding prose).
 */
export function extractJsonFromModelOutput(rawText: string): unknown {
  const trimmed = rawText.trim();
  const fenceMatch = trimmed.match(/```(?:json)?\s*([\s\S]*?)```/i);
  const candidate = fenceMatch?.[1]?.trim() ?? trimmed;

  try {
    return JSON.parse(candidate);
  } catch {
    const firstBrace = candidate.indexOf("{");
    const lastBrace = candidate.lastIndexOf("}");
    if (firstBrace !== -1 && lastBrace > firstBrace) {
      return JSON.parse(candidate.slice(firstBrace, lastBrace + 1));
    }
    throw new Error("Model output did not contain a valid JSON object.");
  }
}

/**
 * Checks that a validated `ProjectConfig` strictly adheres to our Option 2
 * centered `stealth_matte` template (zero wireframe avatars, allowed 2D layouts,
 * and valid relative image paths when images are provided).
 */
export function checkOption2PolicyViolations(
  project: ProjectConfig,
  expectedSlug: string,
  availableImages: readonly string[],
): string[] {
  const errors: string[] = [];

  if (project.product_slug !== expectedSlug) {
    errors.push(
      `product_slug must be '${expectedSlug}', got '${project.product_slug}'`,
    );
  }
  if (project.theme !== "stealth_matte") {
    errors.push(`theme must be 'stealth_matte', got '${project.theme}'`);
  }

  const allowedSet = new Set<string>(OPTION2_ALLOWED_LAYOUTS);
  const imageSet = new Set<string>(availableImages);

  for (const slide of project.slides) {
    if (!allowedSet.has(slide.layout)) {
      errors.push(
        `slide '${slide.id}' uses disallowed layout '${slide.layout}'. Only [${OPTION2_ALLOWED_LAYOUTS.join(", ")}] are allowed (zero wireframe avatars / stage_3d).`,
      );
    }
    if (slide.avatar && slide.avatar !== "none") {
      errors.push(
        `slide '${slide.id}' sets avatar='${slide.avatar}'; wireframe avatars are prohibited in Option 2 intake templates.`,
      );
    }
    if (
      availableImages.length > 0 &&
      slide.image.trim().length > 0 &&
      !imageSet.has(slide.image)
    ) {
      errors.push(
        `slide '${slide.id}' references unknown image '${slide.image}'. Allowed images: [${availableImages.join(", ")}]`,
      );
    }
  }

  return errors;
}

/**
 * Validates raw model JSON against `ProjectSchema` v1.0 + Option 2 policy,
 * automatically invoking `repairFn` up to `maxRetries` times when Zod or policy checks fail.
 */
export async function validateOrRepairProjectConfig(params: {
  readonly initialRawOutput: string;
  readonly expectedSlug: string;
  readonly availableImages: readonly string[];
  readonly repairFn: (
    previousRawOutput: string,
    validationError: string,
    attempt: number,
  ) => Promise<string>;
  readonly maxRetries?: number;
}): Promise<ValidateOrRepairResult> {
  const maxRetries = Math.max(0, params.maxRetries ?? 2);
  let currentRaw = params.initialRawOutput;
  let lastError = "Unknown validation error";

  for (let attempt = 0; attempt <= maxRetries; attempt += 1) {
    try {
      const parsed = extractJsonFromModelOutput(currentRaw);
      const validated = validateProjectJson(parsed);
      const policyErrors = checkOption2PolicyViolations(
        validated,
        params.expectedSlug,
        params.availableImages,
      );
      if (policyErrors.length > 0) {
        throw new Error(`Option 2 template policy violation:\n- ${policyErrors.join("\n- ")}`);
      }
      return {
        project: validated,
        attempts: attempt + 1,
        repaired: attempt > 0,
      };
    } catch (err) {
      lastError = err instanceof Error ? err.message : String(err);
      if (attempt < maxRetries) {
        currentRaw = await params.repairFn(currentRaw, lastError, attempt + 1);
      }
    }
  }

  throw new Error(
    `Failed to validate generated project.json after ${maxRetries + 1} attempt(s): ${lastError}`,
  );
}

/**
 * Builds the prompt for the fast model (`gemini-3.5-flash-lite`) to inspect product photos
 * and raw notes, lock factual specs, and strip risky/unverified TikTok Shop claims.
 */
export function buildFactExtractionPrompt(params: {
  readonly productName: string;
  readonly sourceUrl: string;
  readonly notes: string;
  readonly imagePaths: readonly string[];
}): string {
  return [
    "You are a TikTok Shop product compliance analyst and visual director.",
    "Inspect the attached product photos and raw product notes below.",
    "",
    `Product Name: ${params.productName}`,
    params.sourceUrl ? `Source URL: ${params.sourceUrl}` : "Source URL: (none provided)",
    `Available Image Paths (in exact attachment order): ${JSON.stringify(params.imagePaths)}`,
    "",
    "Raw Product Notes / Specs / Review Pros:",
    params.notes || "(No text notes provided; rely strictly on what is visibly verifiable in the photos.)",
    "",
    "TASK:",
    "1. Extract ONLY factual, verifiable specs and buyer-verified pros.",
    "2. Strip out any risky or unverified TikTok Shop claims (e.g., medical/injury cure claims, guaranteed weight loss or strength gains, '100% unbreakable', unverified percentages, fake urgency/discounts, or claims not backed by notes/photos).",
    "3. Map each attached image path to its best slide role (hero_hook, callout_pointers, comparison_split, spec_pills, or outro) and describe visible hardware/material details.",
    "",
    "Return ONLY valid JSON matching this exact shape (no markdown commentary):",
    JSON.stringify(
      {
        product_summary: "Concise 1-2 sentence factual summary",
        locked_specs: ["Verified spec 1", "Verified spec 2"],
        verified_pros: ["Verified buyer pro 1", "Verified buyer pro 2"],
        stripped_risky_claims: ["Any removed risky claim (or empty array if none)"],
        image_notes: [
          {
            image: "slides/01-photo.jpg",
            best_use: "hero_hook",
            visible_details: "Visible material, color, hardware, and framing notes",
          },
        ],
        target_audience: "Primary shopper persona",
        sizing_note: "Explicit verified sizing info if present, otherwise empty string",
      },
      null,
      2,
    ),
  ].join("\n");
}

/**
 * Builds the prompt for the reasoning model (`gemini-helium`) to synthesize one
 * distinct Option 2 `stealth_matte` video config (`ProjectSchema` v1.0) + caption metadata.
 */
export function buildAngleGenerationPrompt(params: {
  readonly slug: string;
  readonly productName: string;
  readonly blueprint: AngleBlueprint;
  readonly facts: ExtractedProductFacts;
  readonly availableImages: readonly string[];
}): string {
  return [
    "You are an elite TikTok Shop direct-response creative director generating a 60fps product video config.",
    "",
    `Product Slug: ${params.slug}`,
    `Product Name: ${params.productName}`,
    `Angle ID: ${params.blueprint.id} (${params.blueprint.title})`,
    `Angle Creative Focus: ${params.blueprint.focus}`,
    `Recommended Layout Sequence: ${JSON.stringify(params.blueprint.layoutSequence)}`,
    `Allowed Slide Image Paths: ${JSON.stringify(params.availableImages)}`,
    "",
    "Locked Verified Product Facts (NEVER invent specs outside this object):",
    JSON.stringify(params.facts, null, 2),
    "",
    "STRICT SCHEMA & OPTION 2 TEMPLATE RULES:",
    "- Output MUST be a single JSON object with two top-level keys: `project` and `caption`.",
    "- `project.schema_version` MUST be `\"1.0\"`.",
    `- \`project.product_slug\` MUST be \`"${params.slug}"\`.`,
    `- \`project.product_name\` MUST be \`"${params.productName}"\`.`,
    "- `project.theme` MUST be `\"stealth_matte\"`.",
    "- `project.render_mode` MUST be `\"final\"`, `project.render_targets` MUST be `[\"all\"]`, `project.motion_preset` MUST be `\"sleek_tech\"`, `project.closing_style` MUST be `\"angle_aware\"`.",
    "- Every slide `layout` MUST be one of: `\"hero_hook\"`, `\"callout_pointers\"`, `\"comparison_split\"`, `\"spec_pills\"`, `\"outro\"` (ZERO `stage_3d`, ZERO wireframe avatars).",
    "- Every non-empty `slide.image` MUST be chosen verbatim from Allowed Slide Image Paths (for `outro`, `image` may be `\"\"` for a clean native dark-mode card).",
    "- Every slide MUST include `copy` with all 4 keys: `en_soft`, `en_hard`, `bm_soft`, `bm_hard` (Bahasa Melayu natural TikTok tone for `bm_*`, English for `en_*`).",
    "- Respect strict character limits: `badge` <= 40, `headline` <= 80, `subheadline` <= 110, `depth_text` <= 32, `cta_label` <= 64, `promo_pill` <= 48, `callout.label` <= 48, `spec_pills` max 5 items each <= 48 chars, `comparison.left_title`/`right_title` <= 32.",
    "- For `callout_pointers` slides, include 2-3 `callouts` with valid `zone` values (`top-left`, `top-right`, `mid-left`, `mid-right`, `bottom-left`, `bottom-right`).",
    "- For `comparison_split` slides, include `comparison: { left_title, left_specs, right_title, right_specs }`.",
    "- For `spec_pills` slides, include 3-4 concise `spec_pills`.",
    "- For `sfx`, use ONLY: `sub_hit`, `metallic_snap`, `ui_tick`, `whoosh`, `riser`, `chime`, `none`.",
    "- Do NOT invent sizing dimensions if `sizing_note` is empty.",
    "- `caption` MUST have: `caption_en` (punchy 1-2 lines), `caption_bm` (natural Malay 1-2 lines), `hashtags` (array of 3 to 5 niche-relevant hashtags starting with `#`), and `sound_vibe` (recommended commercial TikTok sound style).",
    "",
    "Return ONLY valid JSON with `{ \"project\": { ... }, \"caption\": { ... } }`.",
  ].join("\n");
}

/**
 * Generates `products/<slug>/captions.md` containing per-angle TikTok captions,
 * 3-5 niche-relevant hashtags, recommended commercial sound vibe, and claim-check list.
 */
export function buildCaptionsMarkdown(params: {
  readonly productName: string;
  readonly slug: string;
  readonly sourceUrl?: string;
  readonly facts: ExtractedProductFacts;
  readonly captions: readonly AngleCaptionMeta[];
}): string {
  const lines: string[] = [
    `# ${params.productName} — TikTok Captions & Claim Check`,
    "",
    `- **Product Slug:** \`${params.slug}\``,
  ];

  if (params.sourceUrl?.trim()) {
    lines.push(`- **Source URL:** ${params.sourceUrl.trim()}`);
  }
  lines.push(`- **Target Audience:** ${params.facts.target_audience || "General TikTok Shop buyers"}`);
  lines.push("");

  lines.push("## Claim-Check Summary");
  lines.push("");
  lines.push("### Verified Locked Specs & Pros");
  const verifiedItems = [
    ...params.facts.locked_specs,
    ...params.facts.verified_pros,
  ].filter((item) => item.trim().length > 0);
  if (verifiedItems.length > 0) {
    for (const item of verifiedItems) {
      lines.push(`- [x] ${item.trim()}`);
    }
  } else {
    lines.push("- [x] Visual-only product features confirmed from attached photos.");
  }
  lines.push("");

  lines.push("### Stripped Risky / Unverified Claims");
  const stripped = params.facts.stripped_risky_claims.filter(
    (c) => c.trim().length > 0,
  );
  if (stripped.length > 0) {
    for (const claim of stripped) {
      lines.push(`- [ ] ~~${claim.trim()}~~ _(excluded for TikTok Shop policy safety)_`);
    }
  } else {
    lines.push("- None detected — all source notes were policy-safe.");
  }
  lines.push("");

  lines.push("## Video Angles & Captions");
  lines.push("");

  for (const angle of params.captions) {
    const normalizedTags = angle.hashtags
      .map((tag) => tag.trim())
      .filter((tag) => tag.length > 0)
      .map((tag) => (tag.startsWith("#") ? tag : `#${tag}`))
      .slice(0, 5);

    lines.push(`### ${angle.angle_id} — ${angle.angle_title}`);
    lines.push(`- **Config:** \`${angle.config_path}\``);
    lines.push(`- **Commercial Sound Vibe:** ${angle.sound_vibe || "Minimal dark-tech bass pulse (115–125 BPM, commercial library)"}`);
    lines.push(`- **Hashtags:** ${normalizedTags.join(" ")}`);
    lines.push("");
    lines.push("**EN Caption:**");
    lines.push(`> ${angle.caption_en.trim()}`);
    lines.push("");
    lines.push("**BM Caption:**");
    lines.push(`> ${angle.caption_bm.trim()}`);
    lines.push("");
  }

  return `${lines.join("\n").trimEnd()}\n`;
}
