#!/usr/bin/env node
/**
 * Auto-Crop & Background Removal utility (`scripts/clean-image.mjs`).
 *
 * 1. Trims black iPhone screenshot borders & TikTok Shop UI bars using `sharp`.
 * 2. Extracts clean transparent PNG cutouts using `@imgly/background-removal-node`
 *    (with automatic graceful trim-only fallback if native ONNX binaries fail).
 * 3. Saves cleaned cutouts to `public/projects/<slug>/product/clean/<base-name>.png`.
 *
 * Usage:
 *   node scripts/clean-image.mjs --slug atlas-lever-belt --image listing-05-belt-10mm.png
 *   node scripts/clean-image.mjs --slug atlas-lever-belt --all
 */

import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const IMAGE_EXTENSIONS = new Set([".png", ".webp", ".jpg", ".jpeg"]);

/**
 * Detects whether an RGBA image already has transparent outer corners
 * (i.e. already a clean cutout) so we avoid unnecessary re-matting.
 */
async function hasTransparentCorners(sharpMod, inputPath) {
  const { data, info } = await sharpMod(inputPath)
    .ensureAlpha()
    .raw()
    .toBuffer({ resolveWithObject: true });

  const { width, height, channels } = info;
  if (channels < 4 || width < 4 || height < 4) return false;

  const sampleCoords = [
    [0, 0],
    [width - 1, 0],
    [0, height - 1],
    [width - 1, height - 1],
    [Math.floor(width / 2), 0],
    [Math.floor(width / 2), height - 1],
  ];

  let transparentCount = 0;
  for (const [x, y] of sampleCoords) {
    const alpha = data[(y * width + x) * channels + 3];
    if (alpha < 12) transparentCount += 1;
  }
  return transparentCount >= 4;
}

/**
 * Strips black letterbox bars and iOS top/bottom screenshot UI from tall
 * portrait mobile screenshots (e.g. 1206x2622 TikTok Shop listing grabs)
 * by locating the largest contiguous non-dark content band.
 */
async function cropIphoneScreenshotBars(sharpMod, inputPath) {
  const meta = await sharpMod(inputPath).metadata();
  const width = meta.width ?? 0;
  const height = meta.height ?? 0;

  if (width < 100 || height < 100) {
    return sharpMod(inputPath).png().toBuffer();
  }

  // Only scan for mobile letterbox bars on tall portrait screenshots (aspect > 1.65)
  const isTallScreenshot = height / width > 1.65;
  let working = sharpMod(inputPath);

  if (isTallScreenshot) {
    const { data, info } = await sharpMod(inputPath)
      .removeAlpha()
      .resize({ width: 160 })
      .raw()
      .toBuffer({ resolveWithObject: true });

    const sW = info.width;
    const sH = info.height;
    const ch = info.channels;

    // Classify each scaled row: "content" if average brightness > 28 (clears black iOS bars)
    const isContentRow = new Array(sH).fill(false);
    for (let y = 0; y < sH; y += 1) {
      let sum = 0;
      for (let x = 0; x < sW; x += 1) {
        const idx = (y * sW + x) * ch;
        sum += (data[idx] + data[idx + 1] + data[idx + 2]) / 3;
      }
      isContentRow[y] = sum / sW > 28;
    }

    // Find the largest contiguous bright/content vertical band (the product listing image)
    let bestStart = 0;
    let bestLen = 0;
    let curStart = -1;
    for (let y = 0; y < sH; y += 1) {
      if (isContentRow[y]) {
        if (curStart === -1) curStart = y;
      } else if (curStart !== -1) {
        const len = y - curStart;
        if (len > bestLen) {
          bestLen = len;
          bestStart = curStart;
        }
        curStart = -1;
      }
    }
    if (curStart !== -1 && sH - curStart > bestLen) {
      bestLen = sH - curStart;
      bestStart = curStart;
    }

    if (bestLen > sH * 0.25 && bestLen < sH * 0.92) {
      const top = Math.max(0, Math.floor((bestStart / sH) * height));
      const extractH = Math.min(
        height - top,
        Math.ceil((bestLen / sH) * height),
      );
      if (extractH > 100) {
        console.log(
          `  ↳ Stripped iPhone screenshot bars: cropping y=${top}..${top + extractH} (${width}x${extractH})`,
        );
        working = sharpMod(inputPath).extract({
          left: 0,
          top,
          width,
          height: extractH,
        });
      }
    }
  }

  const croppedBuf = await working.png().toBuffer();

  // Trim uniform outer borders (black/white padding) safely
  try {
    return await sharpMod(croppedBuf).trim({ threshold: 22 }).png().toBuffer();
  } catch {
    return croppedBuf;
  }
}

/**
 * Cleans a raw product photo or iPhone screenshot and writes a trimmed
 * transparent PNG cutout to `public/projects/<slug>/product/clean/<base>.png`.
 */
export async function cleanProductImage({
  inputPath,
  slug,
  outputPath,
  skipBgRemoval = false,
}) {
  if (!fs.existsSync(inputPath)) {
    throw new Error(`Input image not found: ${inputPath}`);
  }

  const baseName = path.basename(inputPath, path.extname(inputPath));
  const resolvedOut =
    outputPath ||
    path.join("public", "projects", slug, "product", "clean", `${baseName}.png`);
  fs.mkdirSync(path.dirname(resolvedOut), { recursive: true });

  let sharpMod;
  try {
    const imported = await import("sharp");
    sharpMod = imported.default ?? imported;
  } catch (err) {
    console.warn(
      `⚠ sharp unavailable (${err instanceof Error ? err.message : String(err)}); copying input image directly to ${resolvedOut}.`,
    );
    fs.copyFileSync(inputPath, resolvedOut);
    return { outputPath: resolvedOut, mode: "copy-fallback" };
  }

  console.log(`→ Cleaning product image: ${inputPath}`);

  // Fast-path: preserve already-transparent RGBA product cutouts losslessly
  if (await hasTransparentCorners(sharpMod, inputPath)) {
    console.log("  ↳ Detected existing transparent RGBA cutout; applying clean alpha trim.");
    let outBuf;
    try {
      outBuf = await sharpMod(inputPath)
        .trim()
        .extend({
          top: 24,
          bottom: 24,
          left: 24,
          right: 24,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png()
        .toBuffer();
    } catch {
      outBuf = await sharpMod(inputPath).png().toBuffer();
    }
    fs.writeFileSync(resolvedOut, outBuf);
    console.log(`✓ Saved cleaned cutout: ${resolvedOut}`);
    return { outputPath: resolvedOut, mode: "alpha-trim" };
  }

  // Step 1: Trim iPhone screenshot borders & UI bars with sharp
  const trimmedBuf = await cropIphoneScreenshotBars(sharpMod, inputPath);

  if (skipBgRemoval) {
    fs.writeFileSync(resolvedOut, trimmedBuf);
    console.log(`✓ Saved trim-only PNG (--skip-bg-removal): ${resolvedOut}`);
    return { outputPath: resolvedOut, mode: "trim-only" };
  }

  // Step 2: Background removal via @imgly/background-removal-node with graceful trim-only fallback
  try {
    const bgRemoval = await import("@imgly/background-removal-node");
    const removeBackground = bgRemoval.removeBackground ?? bgRemoval.default;
    if (typeof removeBackground !== "function") {
      throw new Error("removeBackground export not found");
    }

    console.log("  ↳ Running @imgly/background-removal-node cutout extraction...");
    const inputBlob = new Blob([trimmedBuf], { type: "image/png" });
    const resultBlob = await removeBackground(inputBlob, {
      output: { format: "image/png" },
    });
    const cutoutBuf = Buffer.from(await resultBlob.arrayBuffer());

    let finalBuf;
    try {
      finalBuf = await sharpMod(cutoutBuf)
        .trim()
        .extend({
          top: 24,
          bottom: 24,
          left: 24,
          right: 24,
          background: { r: 0, g: 0, b: 0, alpha: 0 },
        })
        .png()
        .toBuffer();
    } catch {
      finalBuf = cutoutBuf;
    }

    fs.writeFileSync(resolvedOut, finalBuf);
    console.log(`✓ Saved transparent cutout: ${resolvedOut}`);
    return { outputPath: resolvedOut, mode: "bg-removed" };
  } catch (err) {
    console.warn(
      `⚠ Background removal unavailable (${err instanceof Error ? err.message : String(err)}); falling back to sharp trim-only PNG.`,
    );
    fs.writeFileSync(resolvedOut, trimmedBuf);
    console.log(`✓ Saved trim-only fallback PNG: ${resolvedOut}`);
    return { outputPath: resolvedOut, mode: "trim-only-fallback" };
  }
}

function parseCliArgs(argv) {
  const args = {
    slug: "",
    image: "",
    output: "",
    all: false,
    skipBgRemoval: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--slug") args.slug = (argv[++i] ?? "").trim();
    else if (token === "--image") args.image = (argv[++i] ?? "").trim();
    else if (token === "--output") args.output = (argv[++i] ?? "").trim();
    else if (token === "--all") args.all = true;
    else if (token === "--skip-bg-removal") args.skipBgRemoval = true;
    else if (token === "--help" || token === "-h") {
      console.log(
        "Usage: node scripts/clean-image.mjs --slug <slug> [--image <filename>] [--output <path>] [--all] [--skip-bg-removal]",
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

function findSourceImages(slug, requestedImage, all) {
  const searchDirs = [
    path.join("public", "projects", slug, "product"),
    path.join("public", "projects", slug, "raw"),
  ];

  if (requestedImage) {
    if (fs.existsSync(requestedImage)) return [requestedImage];
    for (const dir of searchDirs) {
      const candidate = path.join(dir, requestedImage);
      if (fs.existsSync(candidate)) return [candidate];
    }
    throw new Error(
      `Image "${requestedImage}" not found in ${searchDirs.join(" or ")}.`,
    );
  }

  const found = [];
  for (const dir of searchDirs) {
    if (!fs.existsSync(dir)) continue;
    const files = fs
      .readdirSync(dir)
      .filter((f) => IMAGE_EXTENSIONS.has(path.extname(f).toLowerCase()))
      .sort((a, b) => a.localeCompare(b));
    for (const f of files) {
      found.push(path.join(dir, f));
    }
    if (found.length > 0 && !all) break;
  }

  if (found.length === 0) {
    throw new Error(
      `No images found in ${searchDirs.join(" or ")} for slug "${slug}".`,
    );
  }

  return all ? found : [found[0]];
}

const isDirectCli =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectCli) {
  const args = parseCliArgs(process.argv.slice(2));
  const inputs = findSourceImages(args.slug, args.image, args.all);

  (async () => {
    for (const inputPath of inputs) {
      await cleanProductImage({
        inputPath,
        slug: args.slug,
        outputPath: inputs.length === 1 ? args.output : "",
        skipBgRemoval: args.skipBgRemoval,
      });
    }
  })().catch((err) => {
    console.error(
      `\n✗ clean-image failed: ${err instanceof Error ? err.message : String(err)}`,
    );
    process.exit(1);
  });
}
