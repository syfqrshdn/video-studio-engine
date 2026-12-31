#!/usr/bin/env node
/**
 * Automated Photo-to-3D (.glb) generator powered by free-tier-friendly
 * Hugging Face Spaces:
 *   1. Primary : `tencent/Hunyuan3D-2`
 *   2. Fallback: `tencent/Hunyuan3D-2mini` (automatic fallback if primary is
 *      busy, unavailable, or hits a ZeroGPU duration/quota cap)
 *
 * Uses `@gradio/client` with `process.env.HF_TOKEN`, dynamically inspects each
 * Space's live `/gradio_api/info` schema (`client.view_api()`), uploads the
 * cleaned cutout from `public/projects/<slug>/product/clean/`, calls the
 * textured mesh endpoint (`/generation_all`, falling back to `/shape_generation`
 * or Space-specific multi-step endpoints if needed), and saves the textured
 * binary `.glb` to `public/projects/<slug>/models/<base-name>.glb`.
 *
 * Usage:
 *   HF_TOKEN=hf_xxx node scripts/image-to-3d.mjs --slug atlas-lever-belt
 *   HF_TOKEN=hf_xxx node scripts/image-to-3d.mjs --slug atlas-lever-belt --image belt-10mm-red.png
 *
 * Options:
 *   --slug <product-slug>   Project slug under public/projects/ (required)
 *   --image <filename>      Image filename inside product/clean/, product/, or raw/
 *                           (optional; defaults to primary clean product PNG)
 *   --output <name.glb>     Optional output filename inside models/ (default: <base-name>.glb)
 *   --space <id-or-url>     Override primary HF Space ID or URL (default: tencent/Hunyuan3D-2)
 *   --space-url <url>       Alias for --space
 *   --seed <number>         Deterministic seed (default: 1234)
 *   --steps <number>        Max inference steps cap (default: 20)
 *   --octree-res <number>   Octree resolution override (default: Space default, e.g. 256)
 *   --no-clean              Skip local scripts/clean-image.mjs preprocessing
 *   --dry-run               Validate token & paths without calling Hugging Face Spaces
 */

import fs from "node:fs";
import path from "node:path";
import { cleanProductImage } from "./clean-image.mjs";

const DEFAULT_SPACES = ["tencent/Hunyuan3D-2", "tencent/Hunyuan3D-2mini"];
const IMAGE_EXTENSIONS = new Set([".png", ".webp", ".jpg", ".jpeg"]);

function parseArgs(argv) {
  const args = {
    slug: "",
    image: "",
    output: "",
    space: process.env.IMAGE_TO_3D_SPACE || process.env.HUNYUAN_SPACE_URL || "",
    seed: 1234,
    steps: 20,
    octreeRes: "",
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
    } else if (token === "--seed") args.seed = Number(argv[++i] ?? "1234");
    else if (token === "--steps") args.steps = Number(argv[++i] ?? "20");
    else if (token === "--octree-res") args.octreeRes = (argv[++i] ?? "").trim();
    else if (token === "--dry-run") args.dryRun = true;
    else if (token === "--no-clean") args.noClean = true;
    else if (token === "--help" || token === "-h") {
      console.log(
        "Usage: HF_TOKEN=hf_xxx node scripts/image-to-3d.mjs --slug <slug> [--image <filename>] [--output <name.glb>] [--space tencent/Hunyuan3D-2] [--seed 1234] [--steps 20] [--no-clean] [--dry-run]",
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
        "Hunyuan3D-2 runs on Hugging Face ZeroGPU and requires an authenticated HF token.",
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

function isPrimaryImageParameter(param) {
  const comp = String(param?.component ?? "").toLowerCase();
  const label = String(param?.label ?? "").toLowerCase();
  const name = String(param?.parameter_name ?? "").toLowerCase();
  // Never inject the primary cutout into optional multi-view slots (mv_image_back/left/right)
  if (name.startsWith("mv_") || label.includes("back view") || label.includes("left view") || label.includes("right view")) {
    return false;
  }
  return (
    name === "image" ||
    name === "input_image" ||
    name === "image_prompt" ||
    name === "input" ||
    comp === "image" ||
    comp === "imageeditor" ||
    label.includes("image")
  );
}

function findEndpoint(namedEndpoints, candidates) {
  const keys = Object.keys(namedEndpoints ?? {});
  for (const name of candidates) {
    if (namedEndpoints[name]) return name;
    const alt = name.startsWith("/") ? name.slice(1) : `/${name}`;
    if (namedEndpoints[alt]) return alt;
  }
  for (const name of candidates) {
    const needle = name.replace(/^\/+/, "").toLowerCase();
    const found = keys.find((k) => k.replace(/^\/+/, "").toLowerCase() === needle);
    if (found) return found;
  }
  return null;
}

/**
 * Dynamically maps our clean product cutout & generation knobs onto whatever
 * parameter schema the live Hugging Face Space exposes via `client.view_api()`.
 */
function buildEndpointPayload(endpointDef, { imageRef, seed, steps, octreeRes }) {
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

    if (!attachedImage && imageRef && isPrimaryImageParameter(param)) {
      value = imageRef;
      attachedImage = true;
    } else if (keyLower === "caption" || keyLower === "prompt" || keyLower === "text") {
      // Pure image-to-3D mode: never send a dummy text prompt
      value = null;
    } else if (keyLower === "seed" && Number.isFinite(seed)) {
      value = seed;
    } else if (keyLower === "randomize_seed") {
      value = false;
    } else if (
      (keyLower === "steps" || keyLower === "num_steps" || keyLower === "inference_steps") &&
      Number.isFinite(steps)
    ) {
      value =
        typeof param.parameter_default === "number"
          ? Math.min(param.parameter_default, steps)
          : steps;
    } else if (
      octreeRes &&
      (keyLower === "octree_resolution" || labelLower.includes("octree"))
    ) {
      value =
        typeof param.parameter_default === "number"
          ? Number(octreeRes)
          : String(octreeRes);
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

function collectGlbReferences(value, spaceOrigin, out = []) {
  if (!value) return out;

  if (typeof value === "string") {
    if (/\.glb(\?.*)?$/i.test(value)) {
      const url = /^https?:\/\//i.test(value)
        ? value
        : `${spaceOrigin}/gradio_api/file=${value}`;
      out.push(url);
    }
    return out;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      collectGlbReferences(item, spaceOrigin, out);
    }
    return out;
  }

  if (typeof value === "object") {
    if (typeof value.url === "string" && /\.glb(\?.*)?$/i.test(value.url)) {
      out.push(value.url);
      return out;
    }
    if (typeof value.path === "string" && /\.glb(\?.*)?$/i.test(value.path)) {
      const url = /^https?:\/\//i.test(value.path)
        ? value.path
        : `${spaceOrigin}/gradio_api/file=${value.path}`;
      out.push(url);
      return out;
    }
    for (const v of Object.values(value)) {
      collectGlbReferences(v, spaceOrigin, out);
    }
  }

  return out;
}

/**
 * Hunyuan3D-2 `/generation_all` returns `[white_mesh.glb, textured_mesh.glb, html, stats, seed]`.
 * Always prefer the textured PBR `.glb` over an untextured white mesh!
 */
function selectBestGlbReference(data, spaceOrigin) {
  const all = collectGlbReferences(data, spaceOrigin);
  if (all.length === 0) return null;

  const unique = [...new Set(all)];
  const textured = unique.find((u) => /(textured|paint|color)/i.test(u));
  if (textured) return textured;

  // If multiple GLBs exist (e.g. [white, textured]), the textured export is last.
  return unique[unique.length - 1];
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
      `Step ${endpointName} (${stepLabel}) failed: ${err?.message ?? serializeError(err)}`,
    );
  }
}

async function generateOnSpace({
  Client,
  handle_file,
  spaceId,
  token,
  imagePath,
  seed,
  steps,
  octreeRes,
}) {
  console.log(`\n============================================================`);
  console.log(`→ Connecting to Hugging Face Space: ${spaceId}`);
  const client = await Client.connect(spaceId, {
    token,
    hf_token: token,
  });

  const apiInfo = await client.view_api();
  const namedEndpoints = apiInfo?.named_endpoints ?? {};
  const endpointNames = Object.keys(namedEndpoints);
  console.log(`✓ Connected to ${spaceId}! Session: ${client.session_hash ?? "(managed)"}`);
  console.log(`✓ Live endpoints: ${endpointNames.join(", ") || "(none)"}`);

  const spaceOrigin =
    client.config?.root?.replace(/\/+$/, "") ||
    (spaceId.startsWith("http")
      ? spaceId.replace(/\/+$/, "")
      : `https://${spaceId.toLowerCase().replace("/", "-").replace(/[^a-z0-9-]/g, "-")}.hf.space`);

  const fileRef = handle_file(path.resolve(imagePath));

  // Optional session init (for Spaces that expose /start_session)
  const startSessionEp = findEndpoint(namedEndpoints, ["/start_session"]);
  if (startSessionEp) {
    const payload = buildEndpointPayload(namedEndpoints[startSessionEp], {
      seed,
      steps,
      octreeRes,
    });
    await runGradioStep(client, startSessionEp, payload, "Initialize session");
  }

  // Priority 1: Hunyuan3D-2 / 2mini single-call textured mesh generation (/generation_all)
  const texturedEp = findEndpoint(namedEndpoints, [
    "/generation_all",
    "/generate_all",
    "/generate_textured",
    "/image_to_3d",
    "/generate_3d",
    "/generate",
  ]);

  if (texturedEp) {
    const payload = buildEndpointPayload(namedEndpoints[texturedEp], {
      imageRef: fileRef,
      seed,
      steps,
      octreeRes,
    });
    const res = await runGradioStep(
      client,
      texturedEp,
      payload,
      `Generate textured 3D mesh on ${spaceId}`,
    );
    const glbUrl = selectBestGlbReference(res?.data, spaceOrigin);
    if (glbUrl) {
      console.log(`✓ Selected textured GLB: ${glbUrl}`);
      return glbUrl;
    }

    // If the Space splits generation and GLB export into two steps, check export endpoint
    const exportEp = findEndpoint(namedEndpoints, [
      "/extract_glb",
      "/export_glb",
      "/on_export_click",
      "/generate_glb",
    ]);
    if (exportEp) {
      const exportPayload = buildEndpointPayload(namedEndpoints[exportEp], {
        imageRef: fileRef,
        seed,
        steps,
        octreeRes,
      });
      const exportRes = await runGradioStep(
        client,
        exportEp,
        exportPayload,
        `Export GLB on ${spaceId}`,
      );
      const exportedUrl = selectBestGlbReference(exportRes?.data, spaceOrigin);
      if (exportedUrl) {
        return exportedUrl;
      }
    }
  }

  // Priority 2: Shape-only fallback (e.g. if a mini Space only exposes /shape_generation)
  const shapeEp = findEndpoint(namedEndpoints, [
    "/shape_generation",
    "/generate_shape",
    "/predict",
  ]);
  if (shapeEp) {
    console.log(
      `  ↳ Textured endpoint unavailable on ${spaceId}; trying ${shapeEp}...`,
    );
    const payload = buildEndpointPayload(namedEndpoints[shapeEp], {
      imageRef: fileRef,
      seed,
      steps,
      octreeRes,
    });
    const res = await runGradioStep(
      client,
      shapeEp,
      payload,
      `Generate 3D mesh on ${spaceId}`,
    );
    const glbUrl = selectBestGlbReference(res?.data, spaceOrigin);
    if (glbUrl) {
      return glbUrl;
    }
  }

  throw new Error(
    `Space ${spaceId} completed without returning a downloadable .glb URL. Available endpoints: [${endpointNames.join(", ")}]`,
  );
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
    `✓ Saved 1-to-1 3D model: ${outPath} (${(buf.length / (1024 * 1024)).toFixed(2)} MB)`,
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

  const spaceCandidates = args.space
    ? [args.space, ...DEFAULT_SPACES.filter((s) => s !== args.space)]
    : DEFAULT_SPACES;

  console.log(`Hunyuan3D-2 1-to-1 Photo-to-3D Pipeline (@gradio/client)`);
  console.log(`  Project slug : ${args.slug}`);
  console.log(`  Source image : ${rawInputImagePath}`);
  console.log(`  Target GLB   : ${outPath}`);
  console.log(`  Space chain  : ${spaceCandidates.join(" -> ")}`);
  console.log(`  Inference    : seed=${args.seed}, max_steps=${args.steps}`);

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

  const errors = [];
  let glbUrl = null;
  let winningSpace = "";

  for (const spaceId of spaceCandidates) {
    try {
      glbUrl = await generateOnSpace({
        Client,
        handle_file,
        spaceId,
        token,
        imagePath: inputImagePath,
        seed: args.seed,
        steps: args.steps,
        octreeRes: args.octreeRes,
      });
      winningSpace = spaceId;
      break;
    } catch (err) {
      const msg = err?.message ?? String(err);
      errors.push(`${spaceId}: ${msg}`);
      console.warn(
        `\n⚠ Space ${spaceId} failed (${msg}). Trying next fallback Space if available...`,
      );
    }
  }

  if (!glbUrl) {
    throw new Error(
      `All 3D generation Spaces failed:\n  - ${errors.join("\n  - ")}`,
    );
  }

  console.log(`\n✓ 3D mesh generated successfully via ${winningSpace}!`);
  await downloadGlb(glbUrl, token, outPath);
  console.log(
    "\nNext step: Run `render-trial.yml` (`render_mode: audit-sheet`) to verify 1-to-1 accuracy on iPhone before rendering full MP4.",
  );
}

main().catch((err) => {
  console.error(`\n✖ 3D generation failed: ${err?.message ?? err}`);
  process.exit(1);
});
