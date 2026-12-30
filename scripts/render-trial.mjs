#!/usr/bin/env node
/**
 * Render helper for tiktok-video-hq (`npm run render:trial`).
 *
 * Supports both the data-driven UniversalProductVideo master composition
 * (reading `public/projects/<slug>/project.json`) and legacy trial compositions.
 *
 * Usage:
 *   npm run render:trial -- --slug atlas-lever-belt
 *   npm run render:trial -- --slug atlas-lever-belt --only-audit
 *   npm run render:trial -- --slug _template --trial t01 --comp TemplateT01
 *
 * Options:
 *   --slug <project_slug>    Project slug under public/projects/ (required)
 *   --trial <trial_id>       Trial identifier (default: universal)
 *   --comp <composition_id>  Remotion composition ID (default: UniversalProductVideo)
 *   --tier <trial|final>     Output tier (default: trial)
 *   --skip-typecheck         Skip `npm run typecheck` (useful when CI already ran it)
 *   --only-audit             Only render the 6-frame safe-zone 3x2 audit contact sheet
 *   --only-video             Only render the clean 1080x1920 60fps MP4
 */

import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";

const ENTRY_POINT = "src/index.ts";
const UNIVERSAL_COMP_ID = "UniversalProductVideo";

function parseArgs(argv) {
  const args = {
    slug: "",
    trial: "universal",
    comp: UNIVERSAL_COMP_ID,
    tier: "trial",
    skipTypecheck: false,
    onlyAudit: false,
    onlyVideo: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--slug") args.slug = (argv[++i] ?? "").trim();
    else if (token === "--trial") args.trial = (argv[++i] ?? "").trim() || "universal";
    else if (token === "--comp") args.comp = (argv[++i] ?? "").trim() || UNIVERSAL_COMP_ID;
    else if (token === "--tier") args.tier = (argv[++i] ?? "").trim() || "trial";
    else if (token === "--skip-typecheck") args.skipTypecheck = true;
    else if (token === "--only-audit") args.onlyAudit = true;
    else if (token === "--only-video") args.onlyVideo = true;
    else if (token === "--help" || token === "-h") {
      console.log(
        "Usage: npm run render:trial -- --slug <slug> [--trial <tXX>] [--comp <CompId>] [--tier trial|final] [--skip-typecheck] [--only-audit] [--only-video]",
      );
      process.exit(0);
    } else {
      console.error(`Unknown argument: ${token}`);
      process.exit(1);
    }
  }

  if (!args.slug) {
    console.error("Missing required flag: --slug <project_slug>");
    process.exit(1);
  }
  if (args.tier !== "trial" && args.tier !== "final") {
    console.error(`Invalid --tier "${args.tier}". Must be "trial" or "final".`);
    process.exit(1);
  }
  return args;
}

function buildInputProps(compId, slug, showSafeZones) {
  const props = { showSafeZones };
  if (compId === UNIVERSAL_COMP_ID) {
    props.projectSlug = slug;
  }
  return props;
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

function getPreferredGlRenderer() {
  if (process.env.REMOTION_GL) {
    return process.env.REMOTION_GL;
  }
  // GitHub Actions / headless Linux CI runners have no GPU; swangle (SwiftShader on ANGLE) is Remotion's official WebGL backend there.
  return process.env.CI ? "swangle" : "angle";
}

function runRemotionWithGlFallback(baseArgs, options = {}) {
  const preferredGl = getPreferredGlRenderer();
  const fallbacks = [preferredGl, "swangle", "swiftshader"].filter(
    (v, i, arr) => arr.indexOf(v) === i,
  );

  let lastErr;
  for (let i = 0; i < fallbacks.length; i += 1) {
    const gl = fallbacks[i];
    try {
      return runCommand("npx", [...baseArgs, `--gl=${gl}`], options);
    } catch (err) {
      lastErr = err;
      if (i < fallbacks.length - 1) {
        console.warn(
          `\n⚠ Remotion command failed with --gl=${gl}; retrying with --gl=${fallbacks[i + 1]}...`,
        );
      }
    }
  }
  throw lastErr;
}

function getCompositionMeta(compId, slug) {
  const propsJson = JSON.stringify(buildInputProps(compId, slug, false));
  const res = runRemotionWithGlFallback(
    ["remotion", "compositions", ENTRY_POINT, `--props=${propsJson}`],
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

function buildAuditContactSheet({ compId, slug, trial, meta, outDir }) {
  const frames = computeSixAuditFrames(meta.durationInFrames);
  const tmpDir = path.join(outDir, `tmp-${trial}-audit-frames`);
  fs.mkdirSync(outDir, { recursive: true });
  fs.rmSync(tmpDir, { recursive: true, force: true });
  fs.mkdirSync(tmpDir, { recursive: true });

  const propsJson = JSON.stringify(buildInputProps(compId, slug, true));

  console.log(
    `\nCapturing 6 safe-zone audit stills for ${compId} [slug=${slug}] (${meta.durationInFrames}f @ ${meta.fps}fps, gl=${getPreferredGlRenderer()}): [${frames.join(", ")}]`,
  );

  // Render each of the 6 evenly spaced checkpoint frames with `remotion still`.
  // SafeZoneGuide burns the exact frame/timestamp HUD pill into every frame when showSafeZones=true.
  const renderedByFrame = new Map();
  for (let i = 0; i < frames.length; i += 1) {
    const frameNum = frames[i];
    const stillPath = path.join(
      tmpDir,
      `frame-${String(i + 1).padStart(2, "0")}.png`,
    );

    if (renderedByFrame.has(frameNum)) {
      fs.copyFileSync(renderedByFrame.get(frameNum), stillPath);
      continue;
    }

    runRemotionWithGlFallback([
      "remotion",
      "still",
      ENTRY_POINT,
      compId,
      stillPath,
      `--frame=${frameNum}`,
      `--props=${propsJson}`,
    ]);

    if (!fs.existsSync(stillPath)) {
      throw new Error(
        `Expected rendered still at ${stillPath} for frame ${frameNum}, but file was not created.`,
      );
    }
    renderedByFrame.set(frameNum, stillPath);
  }

  const sheetPath = path.join(outDir, `${trial}-audit-sheet.png`);
  const ffmpeg = resolveFfmpeg();

  // Stitch the 6 portrait stills into one crisp 3x2 contact sheet (1700x1984)
  // using FFmpeg's built-in `tile=3x2` filter (no drawtext/system-font dependency).
  runCommand(ffmpeg.cmd, [
    ...ffmpeg.prefix,
    "-y",
    "-start_number",
    "1",
    "-i",
    path.join(tmpDir, "frame-%02d.png"),
    "-vf",
    "scale=540:960:flags=lanczos,tile=3x2:padding=16:margin=24:color=0x0B0F17",
    "-frames:v",
    "1",
    sheetPath,
  ]);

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
  const propsJson = JSON.stringify(buildInputProps(compId, slug, false));

  runRemotionWithGlFallback([
    "remotion",
    "render",
    ENTRY_POINT,
    compId,
    rawOutPath,
    "--codec=h264",
    "--pixel-format=yuv420p",
    "--crf=18",
    `--props=${propsJson}`,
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

  const meta = getCompositionMeta(args.comp, args.slug);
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
