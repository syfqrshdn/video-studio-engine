#!/usr/bin/env node
/**
 * Automated Photo-to-3D (.glb) generator powered by Hugging Face Space
 * `microsoft/TRELLIS.2` using `@gradio/client` with a single stateful session.
 *
 * Executes the full TRELLIS.2 Gradio pipeline inside ONE persistent session
 * (preserving `gr.State()` + `req.session_hash` across steps):
 *   1. /start_session          (initializes server-side session directory, if exposed)
 *   2. /preprocess_image       (auto-crops & normalizes foreground alpha, if exposed)
 *   3. /image_to_3d or /start_generation (generates 3D shape+material latents into gr.State)
 *   4. /extract_glb or /generate_glb     (decodes & exports textured PBR .glb)
 *
 * Usage:
 *   HF_TOKEN=hf_xxx node scripts/image-to-3d.mjs --slug atlas-lever-belt
 *   HF_TOKEN=hf_xxx node scripts/image-to-3d.mjs --slug atlas-lever-belt --image belt-10mm-red.png
 *
 * Options:
 *   --slug <product-slug>   Project slug under public/projects/ (required)
 *   --image <filename>      Image filename inside public/projects/<slug>/product/ or raw/
 *                           (optional; defaults to primary clean product PNG)
 *   --output <name.glb>     Optional output filename inside models/ (default: <base-name>.glb)
 *   --space <id-or-url>     Override HF Space ID or URL (default: microsoft/TRELLIS.2)
 *   --space-url <url>       Alias for --space
 *   --seed <number>         Optional deterministic seed (default: 0)
 *   --resolution <val>      Resolution tier ("512" | "1024" | "1536", default: "512" for ZeroGPU free-tier limits)
 *   --texture-size <n>      Baked PBR texture size in px (default: 1024)
 *   --decimation-target <n> Target mesh face count for GLB export (default: 200000)
 *   --no-clean              Skip local scripts/clean-image.mjs preprocessing
 *   --dry-run               Validate token & paths without calling TRELLIS.2
 */

import fs from "node:fs";
import path from "node:path";
import { cleanProductImage } from "./clean-image.mjs";

const DEFAULT_SPACE = "microsoft/TRELLIS.2";
const IMAGE_EXTENSIONS = new Set([".png", ".webp", ".jpg", ".jpeg"]);

function parseArgs(argv) {
  const args = {
    slug: "",
    image: "",
    output: "",
    space: process.env.TRELLIS_SPACE_URL || DEFAULT_SPACE,
    seed: 0,
    resolution: "512",
    textureSize: 1024,
    decimationTarget: 200000,
    dryRun: false,
    noClean: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--slug") args.slug = (argv[++i] ?? "").trim();
    else if (token === "--image") args.image = (argv[++i] ?? "").trim();
    else if (token === "--output") args.output = (argv[++i] ?? "").trim();
    else if (token === "--space" || token === "--space-url") {
      args.space = (argv[++i] ?? "").trim();
    } else if (token === "--seed") args.seed = Number(argv[++i] ?? "0");
    else if (token === "--resolution") args.resolution = (argv[++i] ?? "512").trim();
    else if (token === "--texture-size") args.textureSize = Number(argv[++i] ?? "1024");
    else if (token === "--decimation-target") {
      args.decimationTarget = Number(argv[++i] ?? "200000");
    } else if (token === "--dry-run") args.dryRun = true;
    else if (token === "--no-clean") args.noClean = true;
    else if (token === "--help" || token === "-h") {
      console.log(
        "Usage: HF_TOKEN=hf_xxx node scripts/image-to-3d.mjs --slug <slug> [--image <filename>] [--output <name.glb>] [--seed <n>] [--resolution 512] [--texture-size 1024] [--decimation-target 200000] [--no-clean] [--dry-run]",
      );
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${token}`);
      process.exit(1);
    }
  }

  if (!args.slug) {
    console.error("Missing required flag: --slug <product-slug>");
    process.exit(1);
  }
  return args;
}

function requireHfToken() {
  const token = (process.env.HF_TOKEN ?? "").trim();
  if (!token) {
    console.error(
      [
        "Error: HF_TOKEN environment variable is missing.",
        "",
        "microsoft/TRELLIS.2 runs on Hugging Face ZeroGPU and requires an authenticated HF token.",
        "1. Create a token at: https://huggingface.co/settings/tokens",
        "2. Add it to GitHub repo Secrets as `HF_TOKEN` (Settings -> Secrets and variables -> Actions),",
        "   or pass HF_TOKEN=hf_... when running locally.",
      ].join("\n"),
    );
    process.exit(1);
  }
  return token;
}

function resolveInputImage(slug, requestedImage) {
  const cleanDir = path.join("public", "projects", slug, "product", "clean");
  const productDir = path.join("public", "projects", slug, "product");
  const rawDir = path.join("public", "projects", slug, "raw");

  if (requestedImage) {
    const candidates = [
      requestedImage,
      path.join(cleanDir, requestedImage),
      path.join(productDir, requestedImage),
      path.join(rawDir, requestedImage),
    ];
    for (const candidate of candidates) {
      if (fs.existsSync(candidate)) return candidate;
    }
    throw new Error(
      `Requested image "${requestedImage}" not found in product/clean/, product/, or raw/ for slug "${slug}".`,
    );
  }

  const dirsToScan = [cleanDir, productDir, rawDir];
  for (const dir of dirsToScan) {
    if (!fs.existsSync(dir)) continue;
    const candidates = fs
      .readdirSync(dir)
      .filter((f) => IMAGE_EXTENSIONS.has(path.extname(f).toLowerCase()))
      .sort((a, b) => a.localeCompare(b));
    if (candidates.length === 0) continue;

    // Prefer a primary single-product PNG over secondary duo/bag/closeup shots.
    const score = (filename) => {
      const lower = filename.toLowerCase();
      let s = 0;
      if (lower.endsWith(".png")) s += 20;
      if (/(duo|bag|closeup|detail|box|pack|listing)/.test(lower)) s -= 10;
      return s;
    };
    candidates.sort((a, b) => score(b) - score(a) || a.localeCompare(b));
    return path.join(dir, candidates[0]);
  }

  throw new Error(
    `No product image (.png/.webp/.jpg) found in ${cleanDir}, ${productDir}, or ${rawDir}. Upload a product photo into public/inbox/ first.`,
  );
}

function serializeError(err) {
  if (!err) return String(err);
  if (typeof err === "string") return err;
  const out = {};
  for (const key of Object.getOwnPropertyNames(err)) {
    const val = err[key];
    if (typeof val !== "function") {
      out[key] = val;
    }
  }
  for (const [key, val] of Object.entries(err)) {
    if (typeof val !== "function" && !(key in out)) {
      out[key] = val;
    }
  }
  try {
    return JSON.stringify(out, null, 2);
  } catch {
    return String(err?.message ?? err);
  }
}

function isImageParameter(param) {
  const comp = String(param?.component ?? "").toLowerCase();
  const label = String(param?.label ?? "").toLowerCase();
  const name = String(param?.parameter_name ?? "").toLowerCase();
  return (
    comp === "image" ||
    comp === "imageeditor" ||
    label.includes("image") ||
    name === "image" ||
    name === "input" ||
    name === "input_image" ||
    name === "image_prompt"
  );
}

function findEndpoint(namedEndpoints, candidates) {
  const keys = Object.keys(namedEndpoints ?? {});
  for (const name of candidates) {
    if (namedEndpoints[name]) return name;
    const alt = name.startsWith("/") ? name.slice(1) : `/${name}`;
    if (namedEndpoints[alt]) return alt;
  }
  // Case-insensitive substring fallback
  for (const name of candidates) {
    const needle = name.replace(/^\/+/, "").toLowerCase();
    const found = keys.find((k) => k.replace(/^\/+/, "").toLowerCase() === needle);
    if (found) return found;
  }
  return null;
}

/**
 * Builds a Gradio payload matching the live endpoint's `view_api()` parameters.
 * Uses parameter defaults for unspecified controls and applies ZeroGPU-safe
 * overrides (resolution="512", texture_size=1024, decimation_target=200000).
 */
function buildEndpointPayload(
  endpointDef,
  { imageRef, seed, resolution, textureSize, decimationTarget },
) {
  const params = Array.isArray(endpointDef?.parameters)
    ? endpointDef.parameters
    : [];

  if (params.length === 0) {
    return [];
  }

  const named = {};
  const positional = [];
  let attachedImage = false;
  let allHaveNames = true;

  for (const param of params) {
    const key = param.parameter_name;
    const keyLower = String(key ?? "").toLowerCase();
    const labelLower = String(param.label ?? "").toLowerCase();
    let value = param.parameter_has_default ? param.parameter_default : null;

    if (!attachedImage && imageRef && isImageParameter(param)) {
      value = imageRef;
      attachedImage = true;
    } else if (keyLower === "seed" && Number.isFinite(seed)) {
      value = seed;
    } else if (keyLower === "randomize_seed") {
      value = false;
    } else if (
      resolution &&
      (keyLower === "resolution" ||
        keyLower === "res" ||
        keyLower === "pipeline_type" ||
        labelLower === "resolution")
    ) {
      value =
        typeof param.parameter_default === "number"
          ? Number(resolution)
          : String(resolution);
    } else if (
      Number.isFinite(textureSize) &&
      (keyLower === "texture_size" ||
        keyLower === "tex_size" ||
        labelLower.includes("texture size"))
    ) {
      value =
        typeof param.parameter_default === "string"
          ? String(textureSize)
          : Number(textureSize);
    } else if (
      Number.isFinite(decimationTarget) &&
      (keyLower === "decimation_target" ||
        keyLower === "target_faces" ||
        keyLower.includes("decimation") ||
        labelLower.includes("decimation"))
    ) {
      value =
        typeof param.parameter_default === "string"
          ? String(decimationTarget)
          : Number(decimationTarget);
    } else if (
      (keyLower.endsWith("_sampling_steps") || keyLower.endsWith("_steps")) &&
      typeof value === "number" &&
      value > 12
    ) {
      value = 12;
    }

    if (key) {
      named[key] = value;
    } else {
      allHaveNames = false;
    }
    positional.push(value);
  }

  return allHaveNames ? named : positional;
}

function findImageOutputReference(data) {
  if (!data) return null;
  const list = Array.isArray(data) ? data : [data];
  for (const item of list) {
    if (!item) continue;
    if (typeof item === "object") {
      if (typeof item.url === "string" || typeof item.path === "string") {
        return item;
      }
    }
  }
  return null;
}

function findGlbReference(value, spaceOrigin) {
  if (!value) return null;

  if (typeof value === "string") {
    if (/\.glb(\?.*)?$/i.test(value)) {
      if (/^https?:\/\//i.test(value)) return value;
      return `${spaceOrigin}/gradio_api/file=${value}`;
    }
    return null;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findGlbReference(item, spaceOrigin);
      if (found) return found;
    }
    return null;
  }

  if (typeof value === "object") {
    if (typeof value.url === "string" && /\.glb(\?.*)?$/i.test(value.url)) {
      return value.url;
    }
    if (typeof value.path === "string" && /\.glb(\?.*)?$/i.test(value.path)) {
      return /^https?:\/\//i.test(value.path)
        ? value.path
        : `${spaceOrigin}/gradio_api/file=${value.path}`;
    }
    for (const v of Object.values(value)) {
      const found = findGlbReference(v, spaceOrigin);
      if (found) return found;
    }
  }

  return null;
}

function formatPayloadForLog(payload) {
  const sanitize = (v) => {
    if (v && typeof v === "object") {
      if ("path" in v || "url" in v || "meta" in v) {
        return `<file:${v.orig_name ?? v.path ?? v.url ?? "image"}>`;
      }
    }
    return v;
  };
  if (Array.isArray(payload)) {
    return JSON.stringify(payload.map(sanitize));
  }
  const cleanObj = {};
  for (const [k, v] of Object.entries(payload ?? {})) {
    cleanObj[k] = sanitize(v);
  }
  return JSON.stringify(cleanObj);
}

async function runGradioStep(client, endpointName, payload, stepLabel) {
  console.log(
    `\n→ [Step] ${stepLabel}: ${endpointName} ${formatPayloadForLog(payload)}`,
  );

  try {
    const result = await client.predict(endpointName, payload);
    const dataCount = Array.isArray(result?.data) ? result.data.length : 0;
    console.log(`✓ ${endpointName} succeeded (${dataCount} output item(s)).`);
    return result;
  } catch (err) {
    console.error(`✖ Gradio step ${endpointName} (${stepLabel}) FAILED!`);
    console.error("Exact Gradio error payload:");
    console.error(serializeError(err));
    throw new Error(
      `TRELLIS.2 step ${endpointName} (${stepLabel}) failed: ${err?.message ?? serializeError(err)}`,
    );
  }
}

async function downloadGlb(glbUrl, token, outPath) {
  console.log(`\n→ Downloading GLB from ${glbUrl}`);
  const headers = {
    Authorization: `Bearer ${token}`,
    "X-HF-Authorization": `Bearer ${token}`,
  };
  let res = await fetch(glbUrl, { headers });
  // Retry without Authorization header if signed CDN URL rejects Bearer headers
  if (!res.ok && (res.status === 400 || res.status === 401 || res.status === 403)) {
    res = await fetch(glbUrl);
  }
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Failed to download GLB (${res.status} ${res.statusText}): ${text.slice(0, 300)}`,
    );
  }

  const arrayBuf = await res.arrayBuffer();
  const buf = Buffer.from(arrayBuf);
  if (buf.length < 12 || buf.subarray(0, 4).toString("ascii") !== "glTF") {
    throw new Error(
      `Downloaded file (${buf.length} bytes) is not a valid binary .glb (missing 'glTF' magic header).`,
    );
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  fs.writeFileSync(outPath, buf);
  console.log(
    `✓ Saved 1-to-1 TRELLIS.2 3D model: ${outPath} (${(buf.length / (1024 * 1024)).toFixed(2)} MB)`,
  );
}

async function main() {
  const args = parseArgs(process.argv.slice(2));
  const token = requireHfToken();

  const rawInputImagePath = resolveInputImage(args.slug, args.image);
  const baseName = path.basename(
    rawInputImagePath,
    path.extname(rawInputImagePath),
  );
  const outName = args.output
    ? args.output.endsWith(".glb")
      ? args.output
      : `${args.output}.glb`
    : `${baseName}.glb`;
  const outPath = path.join("public", "projects", args.slug, "models", outName);

  console.log(`TRELLIS.2 1-to-1 Photo-to-3D Pipeline (@gradio/client)`);
  console.log(`  Project slug : ${args.slug}`);
  console.log(`  Source image : ${rawInputImagePath}`);
  console.log(`  Target GLB   : ${outPath}`);
  console.log(`  Space target : ${args.space}`);
  console.log(
    `  ZeroGPU opts : resolution=${args.resolution}, texture_size=${args.textureSize}, decimation_target=${args.decimationTarget}`,
  );

  let inputImagePath = rawInputImagePath;
  const alreadyClean = rawInputImagePath.includes(
    `${path.sep}product${path.sep}clean${path.sep}`,
  );
  if (!args.noClean && !args.dryRun && !alreadyClean) {
    console.log(
      `\n→ Auto-cleaning product image via scripts/clean-image.mjs before 3D scan...`,
    );
    const cleaned = await cleanProductImage({
      slug: args.slug,
      inputPath: rawInputImagePath,
    });
    inputImagePath = cleaned.outputPath;
    console.log(`  Cleaned input: ${inputImagePath} (${cleaned.method})`);
  }

  if (args.dryRun) {
    console.log("✓ Dry-run passed: HF_TOKEN present and image path resolved.");
    return;
  }

  let Client;
  let handle_file;
  try {
    const gradio = await import("@gradio/client");
    Client = gradio.Client;
    handle_file = gradio.handle_file;
  } catch (err) {
    throw new Error(
      `Failed to import @gradio/client. Run \`npm install\` first. (${err?.message ?? err})`,
    );
  }

  console.log(`\n→ Connecting to ${args.space} via @gradio/client...`);
  const client = await Client.connect(args.space, {
    token,
    hf_token: token,
  });

  const apiInfo = await client.view_api();
  const namedEndpoints = apiInfo?.named_endpoints ?? {};
  const endpointNames = Object.keys(namedEndpoints);
  console.log(
    `✓ Connected! Session hash: ${client.session_hash ?? "(managed)"}`,
  );
  console.log(`✓ Exposed endpoints: ${endpointNames.join(", ") || "(none)"}`);

  const spaceOrigin =
    client.config?.root?.replace(/\/+$/, "") ||
    (args.space.startsWith("http")
      ? args.space.replace(/\/+$/, "")
      : "https://microsoft-trellis-2.hf.space");

  const sharedOverrides = {
    seed: args.seed,
    resolution: args.resolution,
    textureSize: args.textureSize,
    decimationTarget: args.decimationTarget,
  };

  // Step 1: /start_session (creates req.session_hash user_dir on the Space)
  const startSessionEp = findEndpoint(namedEndpoints, ["/start_session"]);
  if (startSessionEp) {
    const payload = buildEndpointPayload(
      namedEndpoints[startSessionEp],
      sharedOverrides,
    );
    await runGradioStep(client, startSessionEp, payload, "Initialize session");
  } else {
    console.log("  (No /start_session endpoint exposed; proceeding directly.)");
  }

  // Upload/wrap local cleaned PNG for Gradio
  const absoluteImagePath = path.resolve(inputImagePath);
  const rawFileRef = handle_file(absoluteImagePath);
  let activeImageRef = rawFileRef;

  // Step 2: /preprocess_image (normalizes & crops alpha foreground)
  const preprocessEp = findEndpoint(namedEndpoints, [
    "/preprocess_image",
    "/preprocess",
  ]);
  if (preprocessEp) {
    const payload = buildEndpointPayload(namedEndpoints[preprocessEp], {
      ...sharedOverrides,
      imageRef: rawFileRef,
    });
    const prepRes = await runGradioStep(
      client,
      preprocessEp,
      payload,
      "Preprocess image",
    );
    const processedImg = findImageOutputReference(prepRes?.data);
    if (processedImg) {
      activeImageRef = processedImg;
      console.log(
        `  ↳ Using preprocessed image from Space: ${processedImg.path ?? processedImg.url}`,
      );
    }
  } else {
    console.log(
      "  (No /preprocess_image endpoint exposed; using local cleaned PNG directly.)",
    );
  }

  // Step 3: /image_to_3d or /start_generation (generates 3D shape+material latents into gr.State)
  const generateEp = findEndpoint(namedEndpoints, [
    "/image_to_3d",
    "/start_generation",
    "/generate_3d",
    "/generate",
    "/run",
  ]);

  let glbUrl = null;
  if (generateEp) {
    const genPayload = buildEndpointPayload(namedEndpoints[generateEp], {
      ...sharedOverrides,
      imageRef: activeImageRef,
    });
    const genRes = await runGradioStep(
      client,
      generateEp,
      genPayload,
      "Generate 3D latents (ZeroGPU)",
    );
    glbUrl = findGlbReference(genRes?.data, spaceOrigin);
  } else {
    console.log(
      "  (No separate /image_to_3d or /start_generation endpoint found; checking direct GLB endpoint.)",
    );
  }

  // Step 4: /extract_glb or /generate_glb (extracts textured .glb from the SAME session's gr.State)
  if (!glbUrl) {
    const extractEp = findEndpoint(namedEndpoints, [
      "/extract_glb",
      "/generate_glb",
      "/extract_glb_api",
      "/export_glb",
      "/image_to_glb",
    ]);
    if (!extractEp) {
      throw new Error(
        `Could not find a GLB export endpoint in [${endpointNames.join(", ")}].`,
      );
    }

    const extractPayload = buildEndpointPayload(namedEndpoints[extractEp], {
      ...sharedOverrides,
      imageRef: activeImageRef,
    });
    const extractRes = await runGradioStep(
      client,
      extractEp,
      extractPayload,
      "Extract textured PBR GLB",
    );
    glbUrl = findGlbReference(extractRes?.data, spaceOrigin);

    if (!glbUrl) {
      throw new Error(
        `TRELLIS.2 ${extractEp} completed but no .glb reference was found in output: ${JSON.stringify(extractRes?.data).slice(0, 600)}`,
      );
    }
  }

  await downloadGlb(glbUrl, token, outPath);
  console.log(
    "\nNext step: Run `render-trial.yml` (`render_mode: audit-sheet`) to verify 1-to-1 accuracy on iPhone before rendering full MP4.",
  );
}

main().catch((err) => {
  console.error(`\n✖ TRELLIS.2 generation failed: ${err?.message ?? err}`);
  process.exit(1);
});
