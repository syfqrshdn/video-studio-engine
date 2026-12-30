#!/usr/bin/env node
/**
 * Render helper for tiktok-video-hq (`npm run render:trial`).
 *
 * Usage:
 *   npm run render:trial -- --slug _template --trial t01 --comp TemplateT01
 *   npm run render:trial -- --slug _template --trial t01 --comp TemplateT01 --tier final
 *
 * Options:
 *   --slug <project_slug>    Project slug under src/projects/ (required)
 *   --trial <trial_id>       Trial identifier, e.g. t01 (required)
 *   --comp <composition_id>  Remotion composition ID, e.g. TemplateT01 (required)
 *   --tier <trial|final>     Output tier (default: trial)
 *   --skip-typecheck         Skip `npm run typecheck` (useful when CI already ran it)
 *   --only-audit             Only render the 6-frame safe-zone 3x2 audit contact sheet
 *   --only-video             Only render the clean 1080x1920 60fps MP4
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ENTRY_POINT = "src/index.ts";

function parseArgs(argv) {
  const args = {
    slug: "",
    trial: "",
    comp: "",
    tier: "trial",
    skipTypecheck: false,
    onlyAudit: false,
    onlyVideo: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--slug") args.slug = argv[++i] ?? "";
    else if (token === "--trial") args.trial = argv[++i] ?? "";
    else if (token === "--comp") args.comp = argv[++i] ?? "";
    else if (token === "--tier") args.tier = argv[++i] ?? "trial";
    else if (token === "--skip-typecheck") args.skipTypecheck = true;
    else if (token === "--only-audit") args.onlyAudit = true;
    else if (token === "--only-video") args.onlyVideo = true;
    else if (token === "--help" || token === "-h") {
      console.log(
        "Usage: npm run render:trial -- --slug <slug> --trial <tXX> --comp <CompId> [--tier trial|final] [--skip-typecheck] [--only-audit] [--only-video]",
      );
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${token}`);
      process.exit(1);
    }
  }

  if (!args.slug || !args.trial || !args.comp) {
    console.error("Missing required flags: --slug, --trial, and --comp are required.");
    process.exit(1);
  }
  if (args.tier !== "trial" && args.tier !== "final") {
    console.error(`Invalid --tier "${args.tier}". Must be "trial" or "final".`);
    process.exit(1);
  }
  return args;
}

function runCommand(command, cmdArgs, options = {}) {
  const label = [command, ...cmdArgs].join(" ");
  console.log(`\n▶ ${label}`);
  const result = spawnSync(command, cmdArgs, {
    stdio: options.capture ? ["ignore", "pipe", "pipe"] : "inherit",
    encoding: "utf8",
    ...options,
  });

  if (result.error) {
    throw result.error;
  }
  if (result.status !== 0) {
    if (options.capture) {
      if (result.stdout) process.stdout.write(result.stdout);
      if (result.stderr) process.stderr.write(result.stderr);
    }
    throw new Error(`Command failed with exit code ${result.status}: ${label}`);
  }
  return result;
}

function resolveFfmpeg() {
  const probe = spawnSync("ffmpeg", ["-version"], { stdio: "ignore" });
  if (!probe.error && probe.status === 0) {
    return { cmd: "ffmpeg", prefix: [] };
  }
  return { cmd: "npx", prefix: ["remotion", "ffmpeg"] };
}

function getCompositionMeta(compId) {
  const res = runCommand(
    "npx",
    ["remotion", "compositions", ENTRY_POINT],
    { capture: true },
  );
  const combined = `${res.stdout ?? ""}\n${res.stderr ?? ""}`;
  const lines = combined.split(/\r?\n/);

  for (const line of lines) {
    const match = line.trim().match(/^(\S+)\s+(\d+)\s+(\d+)x(\d+)\s+(\d+)\s+\(/);
    if (match && match[1] === compId) {
      return {
        id: match[1],
        fps: Number(match[2]),
        width: Number(match[3]),
        height: Number(match[4]),
        durationInFrames: Number(match[5]),
      };
    }
  }

  throw new Error(
    `Composition "${compId}" not found in ${ENTRY_POINT}. Output:\n${combined}`,
  );
}

function computeSixAuditFrames(durationInFrames) {
  const maxFrame = Math.max(0, durationInFrames - 1);
  if (maxFrame === 0) return [0, 0, 0, 0, 0, 0];
  const frames = [];
  for (let i = 0; i < 6; i += 1) {
    // 6 evenly spaced checkpoints spanning start (0) through final frame (durationInFrames - 1)
    const frame = Math.round((i * maxFrame) / 5);
    frames.push(frame);
  }
  return frames;
}

function findFontFile() {
  const candidates = [
    "/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf",
    "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    "/usr/share/fonts/truetype/liberation/LiberationSans-Bold.ttf",
    "/System/Library/Fonts/Supplemental/Arial Bold.ttf",
  ];
  return candidates.find((p) => fs.existsSync(p)) ?? null;
}

function buildAuditContactSheet({ compId, slug, trial, meta, outDir }) {
  const frames = computeSixAuditFrames(meta.durationInFrames);
  const tmpDir = path.join(outDir, `.tmp-${trial}-audit-frames`);
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(tmpDir, { recursive: true });

  console.log(
    `\nCapturing 6 safe-zone audit frames for ${compId} (${meta.durationInFrames}f @ ${meta.fps}fps): [${frames.join(", ")}]`,
  );

  // Render all 6 frames in one Remotion invocation for speed.
  // Use unique frames list so Remotion writes one file per frame index.
  const uniqueFrames = [...new Set(frames)];
  runCommand("npx", [
    "remotion",
    "render",
    ENTRY_POINT,
    compId,
    tmpDir,
    `--frames=${uniqueFrames.join(",")}`,
    "--image-format=png",
    `--props=${JSON.stringify({ showSafeZones: true })}`,
  ]);

  const renderedPngs = fs
    .readdirSync(tmpDir)
    .filter((f) => f.endsWith(".png"))
    .sort((a, b) => a.localeCompare(b, undefined, { numeric: true }));

  if (renderedPngs.length < uniqueFrames.length) {
    throw new Error(
      `Expected ${uniqueFrames.length} audit PNGs in ${tmpDir}, found ${renderedPngs.length}.`,
    );
  }

  // Map each frame index to its rendered PNG path
  const frameToPath = new Map();
  uniqueFrames.forEach((frameNum, idx) => {
    frameToPath.set(frameNum, path.join(tmpDir, renderedPngs[idx]));
  });
  const orderedPaths = frames.map((f) => frameToPath.get(f));

  const sheetPath = path.join(outDir, `${trial}-audit-sheet.png`);
  const ffmpeg = resolveFfmpeg();
  const fontFile = findFontFile();

  // Tile 6 portrait frames into a crisp 3x2 grid (each tile 540x960 + dark gutter + header strip -> 1680x2060)
  // High-resolution enough to pinch-zoom safe zones sharply on an iPhone screen.
  const tileW = 540;
  const tileH = 960;
  const headerH = 56;
  const pad = 16;

  const inputArgs = [];
  for (const p of orderedPaths) {
    inputArgs.push("-i", p);
  }

  const buildFilterGraph = (withDrawtext) => {
    const chains = [];
    for (let i = 0; i < 6; i += 1) {
      const fNum = frames[i];
      const sec = (fNum / meta.fps).toFixed(2);
      const label = `F${String(fNum).padStart(3, "0")}  (${sec}s)`;
      const base = `[${i}:v]scale=${tileW}:${tileH}:flags=lanczos,pad=${tileW + pad * 2}:${tileH + headerH + pad * 2}:${pad}:${headerH + pad}:color=#0B0F17`;
      if (withDrawtext && fontFile) {
        const safeText = label.replace(/:/g, "\\:");
        chains.push(
          `${base},drawtext=fontfile='${fontFile}':text='${safeText}':fontcolor=#F8FAFC:fontsize=28:x=(w-text_w)/2:y=18[v${i}]`,
        );
      } else {
        chains.push(`${base}[v${i}]`);
      }
    }
    chains.push(`[v0][v1][v2]hstack=inputs=3[top]`);
    chains.push(`[v3][v4][v5]hstack=inputs=3[bot]`);
    chains.push(`[top][bot]vstack=inputs=2[grid]`);
    if (withDrawtext && fontFile) {
      const banner = `${slug} / ${trial} / ${compId}  |  1080x1920 @ ${meta.fps}fps (${meta.durationInFrames}f)  |  SAFE ZONE AUDIT`.replace(
        /:/g,
        "\\:",
      );
      chains.push(
        `[grid]pad=iw:ih+72:0:72:color=#060910,drawtext=fontfile='${fontFile}':text='${banner}':fontcolor=#38BDF8:fontsize=28:x=(w-text_w)/2:y=22[out]`,
      );
    } else {
      chains.push(`[grid]pad=iw:ih+24:0:12:color=#060910[out]`);
    }
    return chains.join(";");
  };

  try {
    runCommand(ffmpeg.cmd, [
      ...ffmpeg.prefix,
      "-y",
      ...inputArgs,
      "-filter_complex",
      buildFilterGraph(Boolean(fontFile)),
      "-map",
      "[out]",
      "-frames:v",
      "1",
      sheetPath,
    ]);
  } catch (err) {
    if (!fontFile) throw err;
    console.warn(
      "FFmpeg drawtext failed; retrying 3x2 audit sheet without drawtext (HUD frame numbers are already burned into SafeZoneGuide).",
    );
    runCommand(ffmpeg.cmd, [
      ...ffmpeg.prefix,
      "-y",
      ...inputArgs,
      "-filter_complex",
      buildFilterGraph(false),
      "-map",
      "[out]",
      "-frames:v",
      "1",
      sheetPath,
    ]);
  }

  fs.rmSync(tmpDir, { recursive: true, force: true });
  console.log(`\n✓ Audit contact sheet ready: ${sheetPath}`);
  return sheetPath;
}

function renderCleanVideo({ compId, slug, trial, tier }) {
  const outPath =
    tier === "final"
      ? path.join("out", slug, "final", `${slug}-final.mp4`)
      : path.join("out", slug, "trials", `${trial}.mp4`);

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const rawOutPath = `${outPath}.raw.mp4`;

  runCommand("npx", [
    "remotion",
    "render",
    ENTRY_POINT,
    compId,
    rawOutPath,
    "--codec=h264",
    "--pixel-format=yuv420p",
    "--crf=18",
    `--props=${JSON.stringify({ showSafeZones: false })}`,
  ]);

  // Fast lossless remux with +faststart so iPhone Safari & Files begin playback instantly.
  const ffmpeg = resolveFfmpeg();
  runCommand(ffmpeg.cmd, [
    ...ffmpeg.prefix,
    "-y",
    "-i",
    rawOutPath,
    "-c",
    "copy",
    "-movflags",
    "+faststart",
    outPath,
  ]);
  fs.rmSync(rawOutPath, { force: true });

  console.log(`\n✓ Clean MP4 ready (+faststart, yuv420p, H.264): ${outPath}`);
  return outPath;
}

function main() {
  const args = parseArgs(process.argv.slice(2));

  if (!args.skipTypecheck) {
    runCommand("npm", ["run", "typecheck"]);
  }

  const trialsOutDir = path.join("out", args.slug, "trials");
  fs.mkdirSync(trialsOutDir, { recursive: true });

  const meta = getCompositionMeta(args.comp);
  if (meta.width !== 1080 || meta.height !== 1920) {
    console.warn(
      `Warning: Composition ${args.comp} is ${meta.width}x${meta.height} (expected 1080x1920 for TikTok 9:16).`,
    );
  }
  if (meta.fps !== 60) {
    console.warn(
      `Warning: Composition ${args.comp} is ${meta.fps}fps (studio standard is 60fps).`,
    );
  }

  const shouldAudit = !args.onlyVideo;
  const shouldVideo = !args.onlyAudit;

  if (shouldAudit) {
    buildAuditContactSheet({
      compId: args.comp,
      slug: args.slug,
      trial: args.trial,
      meta,
      outDir: trialsOutDir,
    });
  }

  if (shouldVideo) {
    renderCleanVideo({
      compId: args.comp,
      slug: args.slug,
      trial: args.trial,
      tier: args.tier,
    });
  }
}

main();
