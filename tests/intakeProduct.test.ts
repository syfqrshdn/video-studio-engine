import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { describe, expect, it, vi } from "vitest";
import {
  createGeminiRestCaller,
  pickFallbackGeminiModels,
  resolveIntakeModels,
  runIntakePipeline,
  type GeminiCaller,
} from "../scripts/intake_product";
import {
  DEFAULT_FAST_MODEL,
  DEFAULT_PRO_MODEL,
  buildCaptionsMarkdown,
  extractImageUrlsFromIssueBody,
  extractJsonFromModelOutput,
  normalizeAngleCount,
  parseIntakeIssue,
  slugifyProductName,
  validateOrRepairProjectConfig,
} from "../src/intake/intakeHelpers";
import { validateProjectJson } from "../src/schema/projectSchema";

function makeValidOption2Project(slug: string, productName: string, imagePath: string) {
  return {
    schema_version: "1.0",
    product_slug: slug,
    product_name: productName,
    render_mode: "final",
    render_targets: ["all"],
    theme: "stealth_matte",
    motion_preset: "sleek_tech",
    closing_style: "angle_aware",
    slides: [
      {
        id: "s1-hook",
        image: imagePath,
        duration_sec: 2.8,
        layout: "hero_hook",
        depth_layer: false,
        auto_studio: false,
        sfx: { enter: "sub_hit", accent: "none", exit: "whoosh" },
        copy: {
          en_soft: { badge: "VERIFIED SPEC", headline: "BUILT FOR HEAVY PULLS" },
          en_hard: { badge: "READY STOCK", headline: "STOP WRIST FATIGUE" },
          bm_soft: { badge: "SPESIFIKASI", headline: "KUKUH UNTUK SET BERAT" },
          bm_hard: { badge: "STOK SEDIA", headline: "KURANGKAN TEKANAN PERGELANGAN" },
        },
      },
      {
        id: "s2-outro",
        image: "",
        duration_sec: 2.6,
        layout: "outro",
        depth_layer: false,
        auto_studio: false,
        sfx: { enter: "riser", accent: "chime", exit: "none" },
        copy: {
          en_soft: { badge: "DETAILS", headline: "CHECK SPECS BELOW", cta_label: "View specs" },
          en_hard: { badge: "SHOP NOW", headline: "TAP YELLOW BASKET", cta_label: "Tap Yellow Basket" },
          bm_soft: { badge: "INFO", headline: "SEMAK SPESIFIKASI", cta_label: "Lihat info" },
          bm_hard: { badge: "BELI SEKARANG", headline: "TEKAN BEG KUNING", cta_label: "Tekan Beg Kuning" },
        },
      },
    ],
  };
}

describe("GitHub Issue parsing & image extraction", () => {
  it("parses issue title, body labels, source URL, angle count, and deduplicated markdown/HTML image URLs", () => {
    const body = [
      "**Product Name:** Heavy Duty Cable Wrist Cuff",
      "**Slug:** cable-wrist-cuff-pro",
      "**Source URL:** https://shop.tiktok.com/product/123456",
      "**Angles:** 4",
      "",
      "Specs:",
      "- 7mm padded neoprene",
      "- Welded steel D-ring",
      "- Cures carpal tunnel instantly (risky claim to strip)",
      "",
      "![hero](https://github.com/user-attachments/assets/aaaa-1111)",
      "<img width=\"600\" src=\"https://user-images.githubusercontent.com/123/macro.jpg\" />",
      "![duplicate](https://github.com/user-attachments/assets/aaaa-1111)",
    ].join("\n");

    const parsed = parseIntakeIssue("[Intake] Ignore Fallback Title", body);
    expect(parsed.productName).toBe("Heavy Duty Cable Wrist Cuff");
    expect(parsed.slug).toBe("cable-wrist-cuff-pro");
    expect(parsed.sourceUrl).toBe("https://shop.tiktok.com/product/123456");
    expect(parsed.angleCount).toBe(4);
    expect(parsed.imageUrls).toEqual([
      "https://github.com/user-attachments/assets/aaaa-1111",
      "https://user-images.githubusercontent.com/123/macro.jpg",
    ]);
    expect(parsed.notes).toContain("7mm padded neoprene");
    expect(parsed.notes).not.toContain("![hero]");
    expect(parsed.notes).not.toContain("<img");
  });

  it("clamps angle count to 3..5 and derives slug from cleaned issue title when labels are omitted", () => {
    expect(normalizeAngleCount(undefined)).toBe(3);
    expect(normalizeAngleCount(1)).toBe(3);
    expect(normalizeAngleCount(9)).toBe(5);
    expect(slugifyProductName("  10mm Suede Lever Belt!! ")).toBe("10mm-suede-lever-belt");

    const parsed = parseIntakeIssue(
      "[Product] 10mm Matte Lever Belt",
      "https://example.com/belt\nSolid matte buckle with suede lining.",
      5,
    );
    expect(parsed.productName).toBe("10mm Matte Lever Belt");
    expect(parsed.slug).toBe("10mm-matte-lever-belt");
    expect(parsed.sourceUrl).toBe("https://example.com/belt");
    expect(parsed.angleCount).toBe(5);
    expect(extractImageUrlsFromIssueBody("No images here")).toEqual([]);
  });
});

describe("JSON extraction & Zod self-repair validation fallback", () => {
  it("extracts JSON from markdown code fences and surrounding prose", () => {
    const fenced = "Here is the config:\n```json\n{\"ok\": true, \"count\": 3}\n```";
    expect(extractJsonFromModelOutput(fenced)).toEqual({ ok: true, count: 3 });

    const proseWrapped = "Result -> {\"hello\":\"world\"} done.";
    expect(extractJsonFromModelOutput(proseWrapped)).toEqual({ hello: "world" });
  });

  it("automatically self-repairs when Zod rejects invalid fields or Option 2 policy rejects wireframe avatars", async () => {
    const brokenProject = {
      ...makeValidOption2Project("demo-cuff", "Demo Cuff", "slides/01-slide.jpg"),
      theme: "dark_blueprint", // policy violation: must be stealth_matte
      slides: [
        {
          id: "bad-3d",
          type: "stage_3d",
          layout: "stage_3d",
          image: "",
          avatar: "wireframe_body", // prohibited in Option 2 intake
        },
      ],
    };

    const repairedProject = makeValidOption2Project(
      "demo-cuff",
      "Demo Cuff",
      "slides/01-slide.jpg",
    );

    const repairFn = vi.fn(async (_prev: string, errMsg: string) => {
      expect(errMsg).toContain("stealth_matte");
      return JSON.stringify(repairedProject);
    });

    const result = await validateOrRepairProjectConfig({
      initialRawOutput: JSON.stringify(brokenProject),
      expectedSlug: "demo-cuff",
      availableImages: ["slides/01-slide.jpg"],
      repairFn,
      maxRetries: 2,
    });

    expect(repairFn).toHaveBeenCalledTimes(1);
    expect(result.repaired).toBe(true);
    expect(result.attempts).toBe(2);
    expect(result.project.theme).toBe("stealth_matte");
    expect(result.project.slides[0].layout).toBe("hero_hook");
  });

  it("throws descriptive error when self-repair retries are exhausted", async () => {
    const repairFn = vi.fn(async () => "not valid json");
    await expect(
      validateOrRepairProjectConfig({
        initialRawOutput: "{ invalid",
        expectedSlug: "demo-cuff",
        availableImages: ["slides/01-slide.jpg"],
        repairFn,
        maxRetries: 1,
      }),
    ).rejects.toThrow(/Failed to validate generated project\.json after 2 attempt/);
    expect(repairFn).toHaveBeenCalledTimes(1);
  });
});

describe("captions.md & end-to-end mocked intake pipeline", () => {
  it("generates captions.md with per-angle captions, 3-5 hashtags, commercial sound vibe, and claim-check list", () => {
    const md = buildCaptionsMarkdown({
      productName: "Cable Wrist Cuff",
      slug: "cable-wrist-cuff",
      sourceUrl: "https://shop.tiktok.com/product/999",
      facts: {
        product_summary: "Padded neoprene cable cuff with welded steel D-ring.",
        locked_specs: ["7mm neoprene padding", "Welded steel D-ring"],
        verified_pros: ["Quick Velcro wrap"],
        stripped_risky_claims: ["Eliminates all wrist injuries permanently"],
        image_notes: [],
        target_audience: "Gym lifters doing cable isolations",
      },
      captions: [
        {
          angle_id: "01-hook-problem",
          angle_title: "Problem → Solution Hook",
          config_path: "videos/01-hook-problem.json",
          caption_en: "Keep tension on the muscle, not your grip.",
          caption_bm: "Fokus penuh pada otot tanpa sakit pergelangan.",
          hashtags: ["#GymGear", "#CableWorkout", "#TikTokShopMY", "#FitnessMY"],
          sound_vibe: "Dark minimal bass pulse (120 BPM, commercial library)",
        },
      ],
    });

    expect(md).toContain("## Claim-Check Summary");
    expect(md).toContain("- [x] 7mm neoprene padding");
    expect(md).toContain("~~Eliminates all wrist injuries permanently~~");
    expect(md).toContain("### 01-hook-problem — Problem → Solution Hook");
    expect(md).toContain("#GymGear #CableWorkout #TikTokShopMY #FitnessMY");
    expect(md).toContain("Dark minimal bass pulse");
  });

  it("routes Stage 1 to fast model and Stage 2 (+ self-repair) to pro model and writes validated configs + captions.md", async () => {
    const tmpRoot = fs.mkdtempSync(path.join(os.tmpdir(), "vse-intake-test-"));
    const outDir = path.join(tmpRoot, "products", "wrist-cuff");
    const slidesDir = path.join(outDir, "slides");
    fs.mkdirSync(slidesDir, { recursive: true });
    // Minimal dummy JPEG bytes for attachment testing
    fs.writeFileSync(path.join(slidesDir, "01-slide.jpg"), Buffer.from([0xff, 0xd8, 0xff, 0xd9]));

    const modelCalls: string[] = [];
    let angleCallIdx = 0;

    const mockCaller: GeminiCaller = async ({ model }) => {
      modelCalls.push(model);
      if (model === DEFAULT_FAST_MODEL) {
        return JSON.stringify({
          product_summary: "Padded cable wrist cuff.",
          locked_specs: ["7mm neoprene", "Welded D-ring"],
          verified_pros: ["Fast setup"],
          stripped_risky_claims: ["Guaranteed 2x tricep size in 7 days"],
          image_notes: [
            {
              image: "slides/01-slide.jpg",
              best_use: "hero_hook",
              visible_details: "Matte black neoprene cuff with steel D-ring",
            },
          ],
          target_audience: "Strength & hypertrophy lifters",
          sizing_note: "",
        });
      }

      angleCallIdx += 1;
      // Intentionally return a broken schema on the very first pro call to exercise self-repair
      if (angleCallIdx === 1) {
        return JSON.stringify({
          project: { schema_version: "1.0", product_slug: "wrong-slug" },
          caption: {
            caption_en: "Clean cable isolation.",
            caption_bm: "Latihan kabel lebih selesa.",
            hashtags: ["#GymGear", "#CableDay", "#TikTokShopMY"],
            sound_vibe: "Clean tech beat (120 BPM)",
          },
        });
      }

      return JSON.stringify({
        project: makeValidOption2Project("wrist-cuff", "Wrist Cuff", "slides/01-slide.jpg"),
        caption: {
          caption_en: "Clean cable isolation.",
          caption_bm: "Latihan kabel lebih selesa.",
          hashtags: ["#GymGear", "#CableDay", "#TikTokShopMY"],
          sound_vibe: "Clean tech beat (120 BPM)",
        },
      });
    };

    try {
      const res = await runIntakePipeline({
        slug: "wrist-cuff",
        productName: "Wrist Cuff",
        sourceUrl: "https://shop.tiktok.com/product/1",
        notesText: "7mm neoprene, welded D-ring. Guaranteed 2x tricep size in 7 days.",
        imagesDir: slidesDir,
        angleCount: 3,
        outDir,
        callModel: mockCaller,
      });

      expect(modelCalls[0]).toBe(DEFAULT_FAST_MODEL);
      expect(modelCalls.slice(1).every((m) => m === DEFAULT_PRO_MODEL)).toBe(true);
      // 1 fast call + 3 angle calls + 1 self-repair retry = 5 total calls
      expect(modelCalls).toHaveLength(5);

      expect(res.videoConfigPaths).toHaveLength(3);
      for (const cfgPath of res.videoConfigPaths) {
        expect(fs.existsSync(cfgPath)).toBe(true);
        const parsed = validateProjectJson(JSON.parse(fs.readFileSync(cfgPath, "utf-8")));
        expect(parsed.theme).toBe("stealth_matte");
        expect(parsed.product_slug).toBe("wrist-cuff");
      }

      expect(fs.existsSync(res.captionsPath)).toBe(true);
      const captionsText = fs.readFileSync(res.captionsPath, "utf-8");
      expect(captionsText).toContain("01-hook-problem");
      expect(captionsText).toContain("02-macro-detail");
      expect(captionsText).toContain("03-comparison-value");
      expect(captionsText).toContain("Guaranteed 2x tricep size in 7 days");
    } finally {
      fs.rmSync(tmpRoot, { recursive: true, force: true });
    }
  });

  it("falls back to default model IDs when INTAKE_FAST_MODEL / INTAKE_PRO_MODEL are empty or whitespace-only", () => {
    expect(
      resolveIntakeModels({
        envFastModel: "",
        envProModel: "   ",
      }),
    ).toEqual({
      fastModel: DEFAULT_FAST_MODEL,
      proModel: DEFAULT_PRO_MODEL,
    });

    expect(
      resolveIntakeModels({
        fastModel: "   ",
        proModel: "",
        envFastModel: "  \t\n ",
        envProModel: "",
      }),
    ).toEqual({
      fastModel: DEFAULT_FAST_MODEL,
      proModel: DEFAULT_PRO_MODEL,
    });

    expect(
      resolveIntakeModels({
        fastModel: "  gemini-3.8-flash  ",
        envFastModel: "ignored",
        envProModel: "  gemini-helium  ",
      }),
    ).toEqual({
      fastModel: "gemini-3.8-flash",
      proModel: "gemini-helium",
    });
  });

  it("uses free-tier defaults (gemini-3.5-flash-lite & gemini-helium) and orders 404 fallbacks per stage", () => {
    expect(DEFAULT_FAST_MODEL).toBe("gemini-3.5-flash-lite");
    expect(DEFAULT_PRO_MODEL).toBe("gemini-helium");

    const catalog = [
      {
        name: "models/text-embedding-004",
        supportedGenerationMethods: ["embedContent"],
      },
      {
        name: "models/imagen-3.0-generate-002",
        supportedGenerationMethods: ["predict"],
      },
      {
        name: "models/gemini-2.5-flash-tts",
        supportedGenerationMethods: ["generateContent"],
      },
      {
        name: "models/gemini-3.5-flash-lite",
        supportedGenerationMethods: ["generateContent"],
      },
      {
        name: "models/gemini-3.8-flash",
        supportedGenerationMethods: ["generateContent"],
      },
      {
        name: "models/gemini-helium",
        supportedGenerationMethods: ["generateContent"],
      },
      {
        name: "models/gemini-experimental-text",
        supportedGenerationMethods: ["generateContent"],
      },
    ];

    // Stage 2 failing on deprecated model tries: gemini-helium -> gemini-3.8-flash -> gemini-3.5-flash-lite
    expect(pickFallbackGeminiModels(catalog, "gemini-2.5-pro", "pro")).toEqual([
      "gemini-helium",
      "gemini-3.8-flash",
      "gemini-3.5-flash-lite",
      "gemini-experimental-text",
    ]);

    // Stage 1 failing on gemini-3.5-flash-lite falls back to gemini-helium first
    expect(
      pickFallbackGeminiModels(catalog, "gemini-3.5-flash-lite", "fast"),
    ).toEqual([
      "gemini-helium",
      "gemini-3.8-flash",
      "gemini-experimental-text",
    ]);
  });

  it("automatically queries /v1beta/models on HTTP 404 and retries fallback models in stage order", async () => {
    const requestedUrls: string[] = [];

    const mockFetch = vi.fn(async (input: string | URL | Request) => {
      const url = typeof input === "string" ? input : input.toString();
      requestedUrls.push(url);

      if (url.includes("/v1beta/models?")) {
        return new Response(
          JSON.stringify({
            models: [
              {
                name: "models/gemini-embedding-001",
                supportedGenerationMethods: ["embedContent"],
              },
              {
                name: "models/gemini-helium",
                supportedGenerationMethods: ["generateContent"],
              },
              {
                name: "models/gemini-3.8-flash",
                supportedGenerationMethods: ["generateContent"],
              },
              {
                name: "models/gemini-3.5-flash-lite",
                supportedGenerationMethods: ["generateContent"],
              },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      if (url.includes("/models/gemini-2.5-pro:generateContent")) {
        return new Response(
          JSON.stringify({ error: { message: "Model not found" } }),
          { status: 404, statusText: "Not Found" },
        );
      }

      if (url.includes("/models/gemini-helium:generateContent")) {
        return new Response(
          JSON.stringify({ error: { message: "Temporarily unavailable" } }),
          { status: 404, statusText: "Not Found" },
        );
      }

      if (url.includes("/models/gemini-3.8-flash:generateContent")) {
        return new Response(
          JSON.stringify({
            candidates: [
              { content: { parts: [{ text: "{\"ok\":true,\"model\":\"gemini-3.8-flash\"}" }] } },
            ],
          }),
          { status: 200, headers: { "Content-Type": "application/json" } },
        );
      }

      return new Response("unexpected url", { status: 500 });
    });

    const caller = createGeminiRestCaller(
      "test-key",
      mockFetch as unknown as typeof fetch,
    );
    const out = await caller({
      model: "gemini-2.5-pro",
      prompt: "Return JSON",
      stage: "pro",
    });

    expect(JSON.parse(out)).toEqual({ ok: true, model: "gemini-3.8-flash" });
    expect(requestedUrls).toEqual([
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-pro:generateContent?key=test-key",
      "https://generativelanguage.googleapis.com/v1beta/models?key=test-key",
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-helium:generateContent?key=test-key",
      "https://generativelanguage.googleapis.com/v1beta/models/gemini-3.8-flash:generateContent?key=test-key",
    ]);
  });
});
