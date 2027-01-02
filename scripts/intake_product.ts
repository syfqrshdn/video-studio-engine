#!/usr/bin/env tsx
/**
 * Automated Product Intake & Multi-Angle Generator (`scripts/intake_product.ts`).
 *
 * Smart Gemini Model Routing (strictly free-tier defaults):
 *   - Fast model (`INTAKE_FAST_MODEL`, default `gemini-3.5-flash-lite`):
 *     Inspects product photos + raw notes, extracts locked factual specs/pros,
 *     and strips risky/unverified TikTok Shop claims.
 *   - Reasoning model (`INTAKE_PRO_MODEL`, default `gemini-helium`):
 *     Generates 3–5 distinct Option 2 `stealth_matte` video configs
 *     (`videos/01-hook-problem.json`, `videos/02-macro-detail.json`, etc.)
 *     validated against `ProjectSchema` v1.0 with automatic self-repair retries.
 *
 * Also supports `--parse-issue` mode (reading `ISSUE_TITLE`, `ISSUE_BODY`,
 * `INPUT_ANGLE_COUNT` from env) for clean GitHub Actions workflow integration.
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import {
  ANGLE_BLUEPRINTS,
  DEFAULT_FAST_MODEL,
  DEFAULT_PRO_MODEL,
  STAGE1_FALLBACK_MODELS,
  STAGE2_FALLBACK_MODELS,
  buildAngleGenerationPrompt,
  buildCaptionsMarkdown,
  buildFactExtractionPrompt,
  extractJsonFromModelOutput,
  normalizeAngleCount,
  parseIntakeIssue,
  slugifyProductName,
  validateOrRepairProjectConfig,
  type AngleCaptionMeta,
  type ExtractedProductFacts,
} from "../src/intake/intakeHelpers";

export type InlineImagePart = {
  readonly mimeType: string;
  readonly base64Data: string;
};

export type IntakeStage = "fast" | "pro";

export type GeminiModelInfo = {
  readonly name?: string;
  readonly supportedGenerationMethods?: readonly string[];
};

export type GeminiCaller = (params: {
  readonly model: string;
  readonly prompt: string;
  readonly images?: readonly InlineImagePart[];
  readonly temperature?: number;
  readonly stage?: IntakeStage;
}) => Promise<string>;

export type IntakePipelineOptions = {
  readonly slug: string;
  readonly productName: string;
  readonly sourceUrl?: string;
  readonly notesFile?: string;
  readonly notesText?: string;
  readonly imagesDir?: string;
  readonly angleCount?: number;
  readonly outDir: string;
  readonly fastModel?: string;
  readonly proModel?: string;
  readonly apiKey?: string;
  readonly callModel?: GeminiCaller;
};

export type IntakePipelineResult = {
  readonly outDir: string;
  readonly videoConfigPaths: readonly string[];
  readonly captionsPath: string;
  readonly facts: ExtractedProductFacts;
  readonly captions: readonly AngleCaptionMeta[];
};

const SUPPORTED_IMAGE_EXTS = new Set([".png", ".jpg", ".jpeg", ".webp"]);

function guessImageMime(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  return "image/jpeg";
}

const EXCLUDED_MODEL_SUBSTRINGS = [
  "embedding",
  "imagen",
  "veo",
  "tts",
  "audio",
  "aqa",
  "bisheng",
  "robotics",
  "computer-use",
  "learnlm",
  "gemma",
];

function stripModelsPrefix(rawName: string): string {
  return rawName.trim().replace(/^models\//i, "");
}

/**
 * Filters active text/multimodal models returned by `GET /v1beta/models`
 * supporting `generateContent`, excludes the failed model, and orders
 * fallbacks according to the stage preference list:
 *   - Stage 1 (`fast`): `gemini-3.5-flash-lite` → `gemini-helium`
 *   - Stage 2 (`pro`):  `gemini-helium` → `gemini-3.8-flash` → `gemini-3.5-flash-lite`
 */
export function pickFallbackGeminiModels(
  availableModels: readonly GeminiModelInfo[],
  failedModel: string,
  stage: IntakeStage = "pro",
): string[] {
  const failedNormalized = stripModelsPrefix(failedModel).toLowerCase();
  const activeSet = new Set<string>();
  const activeIds: string[] = [];

  for (const info of availableModels) {
    const rawName = info.name ?? "";
    const id = stripModelsPrefix(rawName);
    if (!id) continue;
    const lower = id.toLowerCase();
    if (lower === failedNormalized) continue;

    const methods = info.supportedGenerationMethods ?? [];
    if (!methods.includes("generateContent")) continue;

    if (!lower.startsWith("gemini")) continue;
    if (EXCLUDED_MODEL_SUBSTRINGS.some((sub) => lower.includes(sub))) continue;

    if (!activeSet.has(id)) {
      activeSet.add(id);
      activeIds.push(id);
    }
  }

  const preferredOrder =
    stage === "fast" ? STAGE1_FALLBACK_MODELS : STAGE2_FALLBACK_MODELS;
  const ordered: string[] = [];
  const added = new Set<string>();

  for (const pref of preferredOrder) {
    if (activeSet.has(pref) && !added.has(pref)) {
      ordered.push(pref);
      added.add(pref);
    }
  }

  // Append any remaining active gemini text/multimodal models as a last resort
  for (const id of activeIds) {
    if (!added.has(id)) {
      ordered.push(id);
      added.add(id);
    }
  }

  return ordered;
}

/**
 * Native Node 22 REST client for Google Generative Language API (`generateContent`)
 * with automatic HTTP 404 (`NOT_FOUND`) model discovery and fallback retries.
 */
export function createGeminiRestCaller(
  apiKey: string,
  fetchImpl: typeof fetch = fetch,
): GeminiCaller {
  if (!apiKey.trim()) {
    throw new Error(
      "Missing GEMINI_API_KEY environment variable for automated product intake.",
    );
  }

  let cachedModels: GeminiModelInfo[] | null = null;

  const listActiveModels = async (): Promise<GeminiModelInfo[]> => {
    if (cachedModels) return cachedModels;
    const listUrl = `https://generativelanguage.googleapis.com/v1beta/models?key=${encodeURIComponent(apiKey)}`;
    const res = await fetchImpl(listUrl, { method: "GET" });
    if (!res.ok) {
      const body = await res.text().catch(() => "");
      const detail =
        body.trim().replace(/\s+/g, " ").slice(0, 300) ||
        res.statusText?.trim() ||
        "No error body returned";
      throw new Error(
        `Gemini ListModels returned HTTP ${res.status}: ${detail}`,
      );
    }
    const payload = (await res.json()) as { models?: GeminiModelInfo[] };
    cachedModels = Array.isArray(payload.models) ? payload.models : [];
    return cachedModels;
  };

  const invokeGenerateContent = async (
    targetModel: string,
    parts: Array<Record<string, unknown>>,
    temperature: number,
  ): Promise<
    | { readonly ok: true; readonly text: string }
    | { readonly ok: false; readonly status: number; readonly error: Error }
  > => {
    const endpoint = `https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(targetModel)}:generateContent?key=${encodeURIComponent(apiKey)}`;
    const response = await fetchImpl(endpoint, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        contents: [{ role: "user", parts }],
        generationConfig: {
          temperature,
          responseMimeType: "application/json",
        },
      }),
    });

    if (!response.ok) {
      const errBody = await response.text().catch(() => "");
      const trimmedBody = errBody.trim().replace(/\s+/g, " ").slice(0, 400);
      const detail =
        trimmedBody || response.statusText?.trim() || "No error body returned";
      return {
        ok: false,
        status: response.status,
        error: new Error(
          `Gemini API (${targetModel}) returned HTTP ${response.status}: ${detail}`,
        ),
      };
    }

    const json = (await response.json()) as {
      candidates?: Array<{
        content?: { parts?: Array<{ text?: string }> };
      }>;
    };
    const text =
      json.candidates?.[0]?.content?.parts
        ?.map((p) => p.text ?? "")
        .join("")
        .trim() ?? "";

    if (!text) {
      return {
        ok: false,
        status: 500,
        error: new Error(`Gemini API (${targetModel}) returned an empty response.`),
      };
    }

    return { ok: true, text };
  };

  return async ({
    model,
    prompt,
    images = [],
    temperature = 0.25,
    stage = "pro",
  }) => {
    const resolvedModel = model.trim();
    if (!resolvedModel) {
      throw new Error(
        "Gemini model name is empty. Set INTAKE_FAST_MODEL / INTAKE_PRO_MODEL or use the defaults.",
      );
    }

    const parts: Array<Record<string, unknown>> = [{ text: prompt }];
    for (const img of images) {
      parts.push({
        inline_data: {
          mime_type: img.mimeType,
          data: img.base64Data,
        },
      });
    }

    const initial = await invokeGenerateContent(resolvedModel, parts, temperature);
    if (initial.ok) {
      return initial.text;
    }

    if (initial.status !== 404) {
      throw initial.error;
    }

    console.warn(
      `⚠ ${initial.error.message}. Querying /v1beta/models for active free-tier fallback models (stage=${stage})...`,
    );

    const activeModels = await listActiveModels();
    const fallbacks = pickFallbackGeminiModels(
      activeModels,
      resolvedModel,
      stage,
    );

    if (fallbacks.length === 0) {
      throw new Error(
        `${initial.error.message} (No active generateContent fallback models found in /v1beta/models.)`,
      );
    }

    let lastErr: Error = initial.error;
    for (const fallbackModel of fallbacks) {
      console.log(
        `→ [Fallback/${stage}] Retrying generateContent with model '${fallbackModel}'...`,
      );
      const retryRes = await invokeGenerateContent(
        fallbackModel,
        parts,
        temperature,
      );
      if (retryRes.ok) {
        console.log(
          `✓ [Fallback/${stage}] Succeeded with model '${fallbackModel}'.`,
        );
        return retryRes.text;
      }
      lastErr = retryRes.error;
      if (retryRes.status !== 404) {
        throw retryRes.error;
      }
      console.warn(`⚠ Fallback model '${fallbackModel}' also returned HTTP 404.`);
    }

    throw new Error(
      `All Gemini models failed for stage='${stage}' (tried: ${[resolvedModel, ...fallbacks].join(", ")}). Last error: ${lastErr.message}`,
    );
  };
}

function loadImagesForIntake(
  imagesDir: string | undefined,
  outDir: string,
): {
  readonly relativePaths: string[];
  readonly inlineParts: InlineImagePart[];
} {
  if (!imagesDir || !fs.existsSync(imagesDir)) {
    return { relativePaths: [], inlineParts: [] };
  }

  const absImagesDir = path.resolve(imagesDir);
  const absOutDir = path.resolve(outDir);
  const entries = fs
    .readdirSync(absImagesDir, { withFileTypes: true })
    .filter(
      (d) =>
        d.isFile() &&
        SUPPORTED_IMAGE_EXTS.has(path.extname(d.name).toLowerCase()),
    )
    .map((d) => d.name)
    .sort((a, b) => a.localeCompare(b));

  const relativePaths: string[] = [];
  const inlineParts: InlineImagePart[] = [];

  for (const name of entries) {
    const absFile = path.join(absImagesDir, name);
    const relFromOut = path
      .relative(absOutDir, absFile)
      .split(path.sep)
      .join("/");
    const normalizedRel =
      relFromOut.startsWith("..") ? `slides/${name}` : relFromOut;
    relativePaths.push(normalizedRel);

    // Attach up to 6 photos inline for fast vision inspection
    if (inlineParts.length < 6) {
      const bytes = fs.readFileSync(absFile);
      inlineParts.push({
        mimeType: guessImageMime(absFile),
        base64Data: bytes.toString("base64"),
      });
    }
  }

  return { relativePaths, inlineParts };
}

function normalizeExtractedFacts(raw: unknown): ExtractedProductFacts {
  const obj =
    raw && typeof raw === "object" && !Array.isArray(raw)
      ? (raw as Record<string, unknown>)
      : {};
  const toStringList = (val: unknown): string[] =>
    Array.isArray(val)
      ? val.map((v) => String(v ?? "").trim()).filter((v) => v.length > 0)
      : [];

  const imageNotesRaw = Array.isArray(obj.image_notes) ? obj.image_notes : [];
  const image_notes = imageNotesRaw
    .filter((n): n is Record<string, unknown> => Boolean(n && typeof n === "object"))
    .map((n) => ({
      image: String(n.image ?? "").trim(),
      best_use: String(n.best_use ?? "hero_hook").trim(),
      visible_details: String(n.visible_details ?? "").trim(),
    }))
    .filter((n) => n.image.length > 0);

  return {
    product_summary: String(obj.product_summary ?? "").trim(),
    locked_specs: toStringList(obj.locked_specs),
    verified_pros: toStringList(obj.verified_pros),
    stripped_risky_claims: toStringList(obj.stripped_risky_claims),
    image_notes,
    target_audience: String(obj.target_audience ?? "TikTok Shop buyers").trim(),
    sizing_note: String(obj.sizing_note ?? "").trim(),
  };
}

function extractCaptionMeta(
  rawObj: unknown,
  angleId: string,
  angleTitle: string,
  configPath: string,
  productName: string,
): AngleCaptionMeta {
  const container =
    rawObj && typeof rawObj === "object" && !Array.isArray(rawObj)
      ? (rawObj as Record<string, unknown>)
      : {};
  const cap =
    container.caption &&
    typeof container.caption === "object" &&
    !Array.isArray(container.caption)
      ? (container.caption as Record<string, unknown>)
      : {};

  const rawTags = Array.isArray(cap.hashtags)
    ? cap.hashtags.map((t) => String(t ?? "").trim()).filter(Boolean)
    : [];
  const hashtags =
    rawTags.length >= 3
      ? rawTags.slice(0, 5)
      : ["#TikTokShopMY", "#ProductReview", "#DailyGear"];

  return {
    angle_id: angleId,
    angle_title: angleTitle,
    config_path: configPath,
    caption_en:
      String(cap.caption_en ?? "").trim() ||
      `${productName} — built with verified specs. Tap the yellow basket to check details.`,
    caption_bm:
      String(cap.caption_bm ?? "").trim() ||
      `${productName} — kualiti padu untuk kegunaan harian. Tekan beg kuning untuk info lanjut.`,
    hashtags,
    sound_vibe:
      String(cap.sound_vibe ?? "").trim() ||
      "Clean modern dark-tech beat (118 BPM, TikTok Commercial Music Library)",
  };
}

/**
 * Resolves effective Stage 1 (fast) and Stage 2 (pro) Gemini model IDs,
 * ensuring empty or whitespace-only overrides always fall back to valid defaults.
 */
export function resolveIntakeModels(params: {
  readonly fastModel?: string;
  readonly proModel?: string;
  readonly envFastModel?: string;
  readonly envProModel?: string;
}): { readonly fastModel: string; readonly proModel: string } {
  const fastModel =
    params.fastModel?.trim() ||
    params.envFastModel?.trim() ||
    DEFAULT_FAST_MODEL;
  const proModel =
    params.proModel?.trim() ||
    params.envProModel?.trim() ||
    DEFAULT_PRO_MODEL;
  return { fastModel, proModel };
}

/**
 * Executes the full two-stage automated Product Intake & Multi-Angle Generator pipeline.
 */
export async function runIntakePipeline(
  opts: IntakePipelineOptions,
): Promise<IntakePipelineResult> {
  const slug = slugifyProductName(opts.slug);
  const productName = opts.productName.trim() || slug;
  const angleCount = normalizeAngleCount(opts.angleCount);
  const outDir = path.resolve(opts.outDir);
  const videosDir = path.join(outDir, "videos");
  fs.mkdirSync(videosDir, { recursive: true });

  const { fastModel, proModel } = resolveIntakeModels({
    fastModel: opts.fastModel,
    proModel: opts.proModel,
    envFastModel: process.env.INTAKE_FAST_MODEL,
    envProModel: process.env.INTAKE_PRO_MODEL,
  });
  const callModel =
    opts.callModel ??
    createGeminiRestCaller(opts.apiKey ?? process.env.GEMINI_API_KEY ?? "");

  const notes =
    opts.notesText !== undefined
      ? opts.notesText
      : opts.notesFile && fs.existsSync(opts.notesFile)
        ? fs.readFileSync(opts.notesFile, "utf-8")
        : "";

  const { relativePaths: availableImages, inlineParts } = loadImagesForIntake(
    opts.imagesDir,
    outDir,
  );

  // Stage 1: Fast model extracts locked factual specs & strips risky TikTok Shop claims
  console.log(
    `→ [Stage 1/${fastModel}] Inspecting ${inlineParts.length} photo(s) and product notes for '${slug}'...`,
  );
  const factPrompt = buildFactExtractionPrompt({
    productName,
    sourceUrl: opts.sourceUrl ?? "",
    notes,
    imagePaths: availableImages,
  });
  const factRaw = await callModel({
    model: fastModel,
    prompt: factPrompt,
    images: inlineParts,
    temperature: 0.15,
    stage: "fast",
  });
  const facts = normalizeExtractedFacts(extractJsonFromModelOutput(factRaw));
  console.log(
    `✓ Locked ${facts.locked_specs.length} spec(s), ${facts.verified_pros.length} pro(s), stripped ${facts.stripped_risky_claims.length} risky claim(s).`,
  );

  // Stage 2: Reasoning model generates 3–5 distinct Option 2 stealth_matte video configs
  const selectedBlueprints = ANGLE_BLUEPRINTS.slice(0, angleCount);
  const videoConfigPaths: string[] = [];
  const captions: AngleCaptionMeta[] = [];

  for (const blueprint of selectedBlueprints) {
    console.log(
      `→ [Stage 2/${proModel}] Generating angle ${blueprint.id} (${blueprint.title})...`,
    );
    const anglePrompt = buildAngleGenerationPrompt({
      slug,
      productName,
      blueprint,
      facts,
      availableImages,
    });

    let latestEnvelopeRaw = await callModel({
      model: proModel,
      prompt: anglePrompt,
      temperature: 0.35,
      stage: "pro",
    });

    const unwrapProjectJson = (envelopeRaw: string): string => {
      const parsed = extractJsonFromModelOutput(envelopeRaw);
      if (
        parsed &&
        typeof parsed === "object" &&
        !Array.isArray(parsed) &&
        "project" in parsed
      ) {
        return JSON.stringify((parsed as Record<string, unknown>).project);
      }
      return envelopeRaw;
    };

    const { project, attempts, repaired } = await validateOrRepairProjectConfig({
      initialRawOutput: unwrapProjectJson(latestEnvelopeRaw),
      expectedSlug: slug,
      availableImages,
      maxRetries: 2,
      repairFn: async (previousProjectJson, validationError, retryNum) => {
        console.warn(
          `⚠ Angle '${blueprint.id}' validation failed (attempt ${retryNum}), running self-repair via ${proModel}...`,
        );
        const repairPrompt = [
          "Your previous generated `project` JSON failed strict Zod ProjectSchema v1.0 / Option 2 validation.",
          "",
          "Validation Error:",
          validationError,
          "",
          "Previous Invalid JSON:",
          previousProjectJson,
          "",
          `Allowed Slide Image Paths: ${JSON.stringify(availableImages)}`,
          "Fix ALL errors and return ONLY the corrected JSON object for `project` (schema_version: '1.0', theme: 'stealth_matte', zero stage_3d/avatars).",
        ].join("\n");

        const repairedRaw = await callModel({
          model: proModel,
          prompt: repairPrompt,
          temperature: 0.1,
          stage: "pro",
        });
        return unwrapProjectJson(repairedRaw);
      },
    });

    const destPath = path.join(videosDir, blueprint.filename);
    fs.writeFileSync(destPath, `${JSON.stringify(project, null, 2)}\n`, "utf-8");
    videoConfigPaths.push(destPath);

    let captionMeta: AngleCaptionMeta;
    try {
      captionMeta = extractCaptionMeta(
        extractJsonFromModelOutput(latestEnvelopeRaw),
        blueprint.id,
        blueprint.title,
        `videos/${blueprint.filename}`,
        productName,
      );
    } catch {
      captionMeta = extractCaptionMeta(
        {},
        blueprint.id,
        blueprint.title,
        `videos/${blueprint.filename}`,
        productName,
      );
    }
    captions.push(captionMeta);

    console.log(
      `✓ Wrote videos/${blueprint.filename} (${project.slides.length} slides, attempts=${attempts}, repaired=${repaired})`,
    );
  }

  // Stage 3: Write products/<slug>/captions.md
  const captionsMd = buildCaptionsMarkdown({
    productName,
    slug,
    sourceUrl: opts.sourceUrl,
    facts,
    captions,
  });
  const captionsPath = path.join(outDir, "captions.md");
  fs.writeFileSync(captionsPath, captionsMd, "utf-8");
  console.log(`✓ Wrote ${captionsPath}`);

  return {
    outDir,
    videoConfigPaths,
    captionsPath,
    facts,
    captions,
  };
}

function parseCliArgs(argv: string[]): {
  readonly parseIssueMode: boolean;
  readonly options: IntakePipelineOptions;
} {
  let parseIssueMode = false;
  let slug = process.env.INTAKE_SLUG ?? "";
  let productName = process.env.INTAKE_PRODUCT_NAME ?? "";
  let sourceUrl = process.env.INTAKE_SOURCE_URL ?? "";
  let notesFile = process.env.INTAKE_NOTES_FILE ?? "";
  let imagesDir = process.env.INTAKE_IMAGES_DIR ?? "";
  let angleCount = process.env.INTAKE_ANGLE_COUNT
    ? Number(process.env.INTAKE_ANGLE_COUNT)
    : undefined;
  let outDir = process.env.INTAKE_OUT_DIR ?? "";
  let fastModel = process.env.INTAKE_FAST_MODEL ?? "";
  let proModel = process.env.INTAKE_PRO_MODEL ?? "";

  for (let i = 0; i < argv.length; i += 1) {
    const tok = argv[i];
    if (tok === "--parse-issue") parseIssueMode = true;
    else if (tok === "--slug") slug = argv[++i] ?? "";
    else if (tok === "--product-name") productName = argv[++i] ?? "";
    else if (tok === "--source-url") sourceUrl = argv[++i] ?? "";
    else if (tok === "--notes-file") notesFile = argv[++i] ?? "";
    else if (tok === "--images-dir") imagesDir = argv[++i] ?? "";
    else if (tok === "--angle-count") angleCount = Number(argv[++i]);
    else if (tok === "--out-dir") outDir = argv[++i] ?? "";
    else if (tok === "--fast-model") fastModel = argv[++i] ?? "";
    else if (tok === "--pro-model") proModel = argv[++i] ?? "";
    else if (tok === "--help" || tok === "-h") {
      console.log(
        "Usage: npx tsx scripts/intake_product.ts --slug <slug> --product-name <name> [--source-url <url>] [--notes-file <path>] [--images-dir <dir>] [--angle-count 3..5] [--fast-model <id>] [--pro-model <id>] --out-dir <products/slug>",
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown CLI argument: ${tok}`);
    }
  }

  return {
    parseIssueMode,
    options: {
      slug,
      productName,
      sourceUrl: sourceUrl || undefined,
      notesFile: notesFile || undefined,
      imagesDir: imagesDir || undefined,
      angleCount,
      outDir: outDir || (slug ? `products/${slugifyProductName(slug)}` : ""),
      fastModel: fastModel.trim() || undefined,
      proModel: proModel.trim() || undefined,
    },
  };
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  const { parseIssueMode, options } = parseCliArgs(process.argv.slice(2));
  if (parseIssueMode) {
    const title = process.env.ISSUE_TITLE ?? "";
    const body = process.env.ISSUE_BODY ?? "";
    const rawCount = process.env.INPUT_ANGLE_COUNT?.trim();
    const overrideCount = rawCount ? Number(rawCount) : undefined;
    const parsed = parseIntakeIssue(title, body, overrideCount);
    console.log(JSON.stringify(parsed));
    process.exit(0);
  }

  if (!options.slug.trim()) {
    console.error("✖ Missing required --slug (or INTAKE_SLUG)");
    process.exit(1);
  }
  if (!options.productName.trim()) {
    console.error("✖ Missing required --product-name (or INTAKE_PRODUCT_NAME)");
    process.exit(1);
  }
  if (!options.outDir.trim()) {
    console.error("✖ Missing required --out-dir (or INTAKE_OUT_DIR)");
    process.exit(1);
  }

  runIntakePipeline(options).catch((err: unknown) => {
    console.error(
      `✖ Product intake failed: ${err instanceof Error ? err.message : String(err)}`,
    );
    process.exit(1);
  });
}
