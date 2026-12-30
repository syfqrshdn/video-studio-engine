#!/usr/bin/env node
/**
 * Automated Photo-to-3D (.glb) generator powered by Hugging Face Space
 * `microsoft/TRELLIS.2` following the official Spaces `agents.md` contract:
 *   https://huggingface.co/spaces/microsoft/TRELLIS.2/agents.md
 *
 * Uses Node 22 native fetch + FormData (zero external client dependency) and
 * sends `X-HF-Authorization: Bearer $HF_TOKEN` on every request so ZeroGPU
 * quota is billed to your Hugging Face account without exposing the token to
 * Space code.
 *
 * Usage:
 *   HF_TOKEN=hf_xxx node scripts/image-to-3d.mjs --slug atlas-lever-belt
 *   HF_TOKEN=hf_xxx node scripts/image-to-3d.mjs --slug atlas-lever-belt --image belt-10mm-red.png
 *
 * Options:
 *   --slug <product-slug>   Project slug under public/projects/ (required)
 *   --image <filename>      Image filename inside public/projects/<slug>/product/
 *                           (optional; defaults to primary clean product PNG)
 *   --output <name.glb>     Optional output filename inside models/ (default: <base-name>.glb)
 *   --space-url <url>       Override Space base URL (default: https://microsoft-trellis-2.hf.space)
 *   --seed <number>         Optional deterministic seed (default: 0)
 *   --dry-run               Validate token & paths without calling TRELLIS.2
 */

import fs from "node:fs";
import path from "node:path";
import { cleanProductImage } from "./clean-image.mjs";

const DEFAULT_SPACE_URL = "https://microsoft-trellis-2.hf.space";
const IMAGE_EXTENSIONS = new Set([".png", ".webp", ".jpg", ".jpeg"]);

function parseArgs(argv) {
  const args = {
    slug: "",
    image: "",
    output: "",
    spaceUrl: process.env.TRELLIS_SPACE_URL || DEFAULT_SPACE_URL,
    seed: 0,
    dryRun: false,
    noClean: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--slug") args.slug = (argv[++i] ?? "").trim();
    else if (token === "--image") args.image = (argv[++i] ?? "").trim();
    else if (token === "--output") args.output = (argv[++i] ?? "").trim();
    else if (token === "--space-url") args.spaceUrl = (argv[++i] ?? "").trim();
    else if (token === "--seed") args.seed = Number(argv[++i] ?? "0");
    else if (token === "--dry-run") args.dryRun = true;
    else if (token === "--no-clean") args.noClean = true;
    else if (token === "--help" || token === "-h") {
      console.log(
        "Usage: HF_TOKEN=hf_xxx node scripts/image-to-3d.mjs --slug <slug> [--image <filename>] [--output <name.glb>] [--seed <n>] [--no-clean] [--dry-run]",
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

  const dirsToScan = [productDir, rawDir];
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
      if (/(duo|bag|closeup|detail|box|pack)/.test(lower)) s -= 10;
      return s;
    };
    candidates.sort((a, b) => score(b) - score(a) || a.localeCompare(b));
    return path.join(dir, candidates[0]);
  }

  throw new Error(
    `No product image (.png/.webp/.jpg) found in ${productDir} or ${rawDir}. Upload a product photo into public/inbox/ first.`,
  );
}

function guessMimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".webp") return "image/webp";
  return "image/jpeg";
}

function authHeaders(token, extra = {}) {
  return {
    "X-HF-Authorization": `Bearer ${token}`,
    ...extra,
  };
}

async function fetchGradioInfo(spaceUrl, token) {
  const url = `${spaceUrl}/gradio_api/info`;
  console.log(`→ Fetching TRELLIS.2 API schema: ${url}`);
  const res = await fetch(url, { headers: authHeaders(token) });
  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Failed to fetch /gradio_api/info (${res.status} ${res.statusText}): ${text.slice(0, 300)}`,
    );
  }
  return res.json();
}

async function uploadImageToSpace(spaceUrl, token, imagePath) {
  const url = `${spaceUrl}/gradio_api/upload`;
  const fileName = path.basename(imagePath);
  const buffer = fs.readFileSync(imagePath);
  const form = new FormData();
  form.append(
    "files",
    new Blob([buffer], { type: guessMimeType(imagePath) }),
    fileName,
  );

  console.log(`→ Uploading ${imagePath} (${(buffer.length / 1024).toFixed(1)} KB) to ${url}`);
  const res = await fetch(url, {
    method: "POST",
    headers: authHeaders(token),
    body: form,
  });

  if (!res.ok) {
    const text = await res.text().catch(() => "");
    throw new Error(
      `Failed to upload image (${res.status} ${res.statusText}): ${text.slice(0, 300)}`,
    );
  }

  const uploaded = await res.json();
  if (!Array.isArray(uploaded) || typeof uploaded[0] !== "string") {
    throw new Error(
      `Unexpected /gradio_api/upload response: ${JSON.stringify(uploaded)}`,
    );
  }

  return {
    path: uploaded[0],
    meta: { _type: "gradio.FileData" },
    orig_name: fileName,
  };
}

function isImageParameter(param) {
  const comp = String(param.component ?? "").toLowerCase();
  const label = String(param.label ?? "").toLowerCase();
  const name = String(param.parameter_name ?? "").toLowerCase();
  return (
    comp === "image" ||
    comp === "imageeditor" ||
    label.includes("image") ||
    name === "image" ||
    name === "input_image" ||
    name === "image_prompt"
  );
}

function buildNamedAndPositionalInputs(endpointDef, fileData, seed) {
  const params = Array.isArray(endpointDef.parameters)
    ? endpointDef.parameters
    : [];
  const named = {};
  const positional = [];
  let attachedImage = false;

  for (const param of params) {
    const key = param.parameter_name;
    let value = param.parameter_has_default ? param.parameter_default : null;

    if (!attachedImage && isImageParameter(param)) {
      value = fileData;
      attachedImage = true;
    } else if (key === "seed" && Number.isFinite(seed)) {
      value = seed;
    } else if (key === "randomize_seed") {
      value = false;
    }

    if (key) {
      named[key] = value;
    }
    positional.push(value);
  }

  return { named, positional, attachedImage };
}

async function callAndPollEndpoint({
  spaceUrl,
  token,
  endpointName,
  namedPayload,
  positionalPayload,
}) {
  const cleanName = endpointName.replace(/^\/+/, "");
  const v2Url = `${spaceUrl}/gradio_api/call/v2/${cleanName}`;

  console.log(`→ Calling endpoint /${cleanName} via agents.md v2 API...`);
  let callRes = await fetch(v2Url, {
    method: "POST",
    headers: authHeaders(token, { "Content-Type": "application/json" }),
    body: JSON.stringify(namedPayload),
  });

  // Fallback to Gradio v1 positional call endpoint if the Space doesn't accept v2 named JSON
  if (!callRes.ok && (callRes.status === 404 || callRes.status === 405 || callRes.status === 422)) {
    const v1Url = `${spaceUrl}/gradio_api/call/${cleanName}`;
    console.log(`  ↳ v2 returned ${callRes.status}; retrying via ${v1Url}`);
    callRes = await fetch(v1Url, {
      method: "POST",
      headers: authHeaders(token, { "Content-Type": "application/json" }),
      body: JSON.stringify({ data: positionalPayload }),
    });
  }

  if (!callRes.ok) {
    const errText = await callRes.text().catch(() => "");
    throw new Error(
      `Failed to enqueue /${cleanName} (${callRes.status} ${callRes.statusText}): ${errText.slice(0, 400)}`,
    );
  }

  const callJson = await callRes.json();
  const eventId = callJson?.event_id;
  if (!eventId) {
    throw new Error(
      `Missing event_id from /${cleanName} response: ${JSON.stringify(callJson)}`,
    );
  }

  const pollUrl = `${spaceUrl}/gradio_api/call/${cleanName}/${eventId}`;
  console.log(`→ Streaming SSE result from ${pollUrl} (ZeroGPU may take 30–180s)...`);

  const sseRes = await fetch(pollUrl, {
    headers: authHeaders(token, { Accept: "text/event-stream" }),
  });

  if (!sseRes.ok || !sseRes.body) {
    const errText = await sseRes.text().catch(() => "");
    throw new Error(
      `Failed to poll /${cleanName}/${eventId} (${sseRes.status}): ${errText.slice(0, 400)}`,
    );
  }

  const reader = sseRes.body.getReader();
  const decoder = new TextDecoder();
  let buffer = "";
  let currentEvent = "";
  let completeData = null;

  while (true) {
    const { done, value } = await reader.read();
    if (done) break;
    buffer += decoder.decode(value, { stream: true });

    const lines = buffer.split(/\r?\n/);
    buffer = lines.pop() ?? "";

    for (const rawLine of lines) {
      const line = rawLine.trim();
      if (!line) continue;

      if (line.startsWith("event:")) {
        currentEvent = line.slice("event:".length).trim();
      } else if (line.startsWith("data:")) {
        const payload = line.slice("data:".length).trim();
        if (currentEvent === "error") {
          throw new Error(`TRELLIS.2 /${cleanName} failed: ${payload}`);
        }
        if (currentEvent === "complete") {
          completeData = JSON.parse(payload);
        } else if (currentEvent === "generating") {
          process.stdout.write(".");
        }
      }
    }
  }

  if (completeData === null) {
    throw new Error(
      `SSE stream for /${cleanName} ended without an 'event: complete' payload.`,
    );
  }
  console.log(`\n✓ Endpoint /${cleanName} completed.`);
  return completeData;
}

function findGlbReference(value, spaceUrl) {
  if (!value) return null;

  if (typeof value === "string") {
    if (/\.glb(\?.*)?$/i.test(value)) {
      if (/^https?:\/\//i.test(value)) return value;
      return `${spaceUrl}/gradio_api/file=${value}`;
    }
    return null;
  }

  if (Array.isArray(value)) {
    for (const item of value) {
      const found = findGlbReference(item, spaceUrl);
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
        : `${spaceUrl}/gradio_api/file=${value.path}`;
    }
    for (const v of Object.values(value)) {
      const found = findGlbReference(v, spaceUrl);
      if (found) return found;
    }
  }

  return null;
}

function selectPrimaryEndpoint(namedEndpoints) {
  const entries = Object.entries(namedEndpoints ?? {});
  if (entries.length === 0) {
    throw new Error("No named_endpoints found in /gradio_api/info.");
  }

  // Prefer single-shot GLB generation endpoints first, then image_to_3d, then any endpoint accepting an image & returning a 3D model/file.
  const priorityNames = [
    "/generate_glb",
    "/image_to_glb",
    "/image_to_3d",
    "/generate",
    "/run",
    "/predict",
  ];

  for (const name of priorityNames) {
    if (namedEndpoints[name]) {
      return [name, namedEndpoints[name]];
    }
  }

  const imageToModel = entries.find(([, def]) => {
    const hasImg = (def.parameters ?? []).some(isImageParameter);
    const hasFileOut = (def.returns ?? []).some((r) =>
      /model3d|file|download/i.test(String(r.component ?? "")),
    );
    return hasImg && hasFileOut;
  });
  if (imageToModel) return imageToModel;

  const anyImage = entries.find(([, def]) =>
    (def.parameters ?? []).some(isImageParameter),
  );
  if (anyImage) return anyImage;

  return entries[0];
}

async function downloadGlb(glbUrl, token, outPath) {
  console.log(`→ Downloading GLB from ${glbUrl}`);
  const res = await fetch(glbUrl, { headers: authHeaders(token) });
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
  const spaceUrl = args.spaceUrl.replace(/\/+$/, "");

  const rawImagePath = resolveInputImage(args.slug, args.image);
  const baseName = path.basename(rawImagePath, path.extname(rawImagePath));
  const outputFileName = args.output
    ? args.output.endsWith(".glb")
      ? args.output
      : `${args.output}.glb`
    : `${baseName}.glb`;
  const outputPath = path.join(
    "public",
    "projects",
    args.slug,
    "models",
    outputFileName,
  );

  console.log("=== TRELLIS.2 Photo-to-3D Pipeline ===");
  console.log(`  Product slug : ${args.slug}`);
  console.log(`  Source image : ${rawImagePath}`);
  console.log(`  Output model : ${outputPath}`);
  console.log(`  Space URL    : ${spaceUrl}`);

  if (args.dryRun) {
    console.log("✓ Dry-run passed (HF_TOKEN present, input image resolved).");
    return;
  }

  let uploadSourcePath = rawImagePath;
  const alreadyClean = rawImagePath
    .split(path.sep)
    .join("/")
    .includes("/product/clean/");
  if (!args.noClean && !alreadyClean) {
    const cleaned = await cleanProductImage({
      inputPath: rawImagePath,
      slug: args.slug,
    });
    uploadSourcePath = cleaned.outputPath;
    console.log(`  Clean cutout : ${uploadSourcePath} (${cleaned.mode})`);
  }

  const info = await fetchGradioInfo(spaceUrl, token);
  const namedEndpoints = info?.named_endpoints ?? {};
  console.log(
    `  Endpoints    : ${Object.keys(namedEndpoints).join(", ") || "(none)"}`,
  );

  const fileData = await uploadImageToSpace(spaceUrl, token, uploadSourcePath);
  const [primaryName, primaryDef] = selectPrimaryEndpoint(namedEndpoints);
  const { named, positional } = buildNamedAndPositionalInputs(
    primaryDef,
    fileData,
    args.seed,
  );

  const primaryResult = await callAndPollEndpoint({
    spaceUrl,
    token,
    endpointName: primaryName,
    namedPayload: named,
    positionalPayload: positional,
  });

  let glbUrl = findGlbReference(primaryResult, spaceUrl);

  // Support 2-step TRELLIS.2 Spaces (image_to_3d -> extract_glb) if GLB wasn't directly returned
  if (!glbUrl && namedEndpoints["/extract_glb"]) {
    console.log("→ Primary step returned preview/state; invoking /extract_glb...");
    const extractDef = namedEndpoints["/extract_glb"];
    const extractNamed = {};
    const extractPositional = [];
    for (const p of extractDef.parameters ?? []) {
      const val = p.parameter_has_default ? p.parameter_default : null;
      if (p.parameter_name) extractNamed[p.parameter_name] = val;
      extractPositional.push(val);
    }
    const extractResult = await callAndPollEndpoint({
      spaceUrl,
      token,
      endpointName: "/extract_glb",
      namedPayload: extractNamed,
      positionalPayload: extractPositional,
    });
    glbUrl = findGlbReference(extractResult, spaceUrl);
  }

  if (!glbUrl) {
    throw new Error(
      `TRELLIS.2 completed but no .glb URL was found in output: ${JSON.stringify(primaryResult).slice(0, 500)}`,
    );
  }

  await downloadGlb(glbUrl, token, outputPath);
}

main().catch((err) => {
  console.error(`\n✗ image-to-3d failed: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
