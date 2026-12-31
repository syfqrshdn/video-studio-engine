#!/usr/bin/env tsx
/**
 * Headless Remotion + FFmpeg Variant Renderer (`scripts/render_variant.ts`).
 *
 * Usage:
 *   npx tsx scripts/render_variant.ts \
 *     --project path/to/project.json \
 *     --variant en_soft \
 *     --mode final \
 *     --cutout-dir out/cutouts \
 *     --out out/product__en_soft__final.mp4
 *
 * Pipeline:
 *   1. Validates `project.json` v1 via Zod.
 *   2. Synthesizes synchronized 48kHz stereo procedural SFX WAV via `sfxSynthesizer.ts`.
 *   3. Serves local keyframes + BiRefNet cutouts via an ephemeral loopback HTTP server.
 *   4. Renders frames via Remotion (`draft`: 720x1280@30fps, `final`: 1080x1920@60fps).
 *   5. Masters audio via FFmpeg (`-14 LUFS`, `-1.0 dBTP` loudnorm with silent-track guard)
 *      and encodes H.264 High profile `yuv420p` `+faststart` (final CRF 17, maxrate 18M,
 *      bufsize 36M to preserve dark matte & suede textures under TikTok compression).
 *   6. Verifies output MP4 streams via `ffprobe`.
 */

import { execFileSync } from "node:child_process";
import fs from "node:fs";
import http from "node:http";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { bundle } from "@remotion/bundler";
import { renderMedia, selectComposition } from "@remotion/renderer";
import { compileTimelineWav } from "../src/audio/sfxSynthesizer";
import type { ProductVideoProps } from "../src/remotion/ProductVideo";
import {
  VARIANT_KEYS,
  computeTotalDurationInFrames,
  resolveRenderSpecs,
  validateProjectJson,
  type RenderMode,
  type VariantKey,
} from "../src/schema/projectSchema";

export type RenderVariantOptions = {
  readonly projectPath: string;
  readonly variant: VariantKey;
  readonly mode?: RenderMode;
  readonly cutoutDir?: string;
  readonly outPath: string;
  readonly serveUrlOverride?: string;
};

type ProbeStream = {
  readonly codec_type?: string;
  readonly codec_name?: string;
  readonly pix_fmt?: string;
  readonly width?: number;
  readonly height?: number;
  readonly r_frame_rate?: string;
};

export type FfprobeVerification = {
  readonly width: number;
  readonly height: number;
  readonly videoCodec: string;
  readonly pixFmt: string;
  readonly hasAudio: boolean;
  readonly durationSec: number;
  readonly sizeBytes: number;
};

function guessMimeType(filePath: string): string {
  const ext = path.extname(filePath).toLowerCase();
  if (ext === ".png") return "image/png";
  if (ext === ".jpg" || ext === ".jpeg") return "image/jpeg";
  if (ext === ".webp") return "image/webp";
  if (ext === ".svg") return "image/svg+xml";
  if (ext === ".wav") return "audio/wav";
  return "application/octet-stream";
}

function startStaticAssetServer(
  routes: ReadonlyMap<string, string>,
): Promise<{ readonly baseUrl: string; readonly close: () => Promise<void> }> {
  return new Promise((resolve, reject) => {
    const server = http.createServer((req, res) => {
      const pathname = decodeURIComponent((req.url ?? "/").split("?")[0]);
      const localPath = routes.get(pathname);
      if (!localPath || !fs.existsSync(localPath)) {
        res.writeHead(404);
        res.end("Not Found");
        return;
      }
      const stat = fs.statSync(localPath);
      res.writeHead(200, {
        "Content-Type": guessMimeType(localPath),
        "Content-Length": stat.size,
        "Access-Control-Allow-Origin": "*",
      });
      fs.createReadStream(localPath).pipe(res);
    });

    server.on("error", reject);
    server.listen(0, "127.0.0.1", () => {
      const addr = server.address();
      if (!addr || typeof addr === "string") {
        reject(new Error("Failed to bind ephemeral asset server"));
        return;
      }
      resolve({
        baseUrl: `http://127.0.0.1:${addr.port}`,
        close: () =>
          new Promise<void>((resClose) => {
            server.close(() => resClose());
          }),
      });
    });
  });
}

export function verifyOutputWithFfprobe(
  mp4Path: string,
  expectedWidth: number,
  expectedHeight: number,
): FfprobeVerification {
  if (!fs.existsSync(mp4Path)) {
    throw new Error(`Output MP4 not found: ${mp4Path}`);
  }
  const sizeBytes = fs.statSync(mp4Path).size;
  if (sizeBytes < 1024) {
    throw new Error(`Output MP4 is unexpectedly small (${sizeBytes} bytes): ${mp4Path}`);
  }

  const raw = execFileSync(
    "ffprobe",
    [
      "-v",
      "error",
      "-show_streams",
      "-show_format",
      "-of",
      "json",
      mp4Path,
    ],
    { encoding: "utf-8" },
  );

  const parsed = JSON.parse(raw) as {
    streams?: ProbeStream[];
    format?: { duration?: string };
  };
  const streams = parsed.streams ?? [];
  const videoStream = streams.find((s) => s.codec_type === "video");
  const audioStream = streams.find((s) => s.codec_type === "audio");

  if (!videoStream) {
    throw new Error(`ffprobe found no video stream in ${mp4Path}`);
  }
  if (videoStream.codec_name !== "h264") {
    throw new Error(`Expected h264 video codec, got '${videoStream.codec_name}'`);
  }
  if (videoStream.pix_fmt !== "yuv420p") {
    throw new Error(`Expected yuv420p pixel format, got '${videoStream.pix_fmt}'`);
  }
  if (videoStream.width !== expectedWidth || videoStream.height !== expectedHeight) {
    throw new Error(
      `Expected ${expectedWidth}x${expectedHeight}, got ${videoStream.width}x${videoStream.height}`,
    );
  }
  if (!audioStream) {
    throw new Error(`ffprobe found no audio stream in ${mp4Path}`);
  }

  return {
    width: videoStream.width,
    height: videoStream.height,
    videoCodec: videoStream.codec_name,
    pixFmt: videoStream.pix_fmt,
    hasAudio: Boolean(audioStream),
    durationSec: Number(parsed.format?.duration ?? "0"),
    sizeBytes,
  };
}

export async function renderVariant(
  opts: RenderVariantOptions,
): Promise<FfprobeVerification> {
  const projectFile = path.resolve(opts.projectPath);
  const projectDir = path.dirname(projectFile);
  const rawJson = JSON.parse(fs.readFileSync(projectFile, "utf-8")) as unknown;
  const project = validateProjectJson(rawJson);
  const specs = resolveRenderSpecs(project, opts.mode);
  const resolvedProject = {
    ...project,
    render_mode: specs.mode,
    fps: specs.fps,
    resolution: { width: specs.width, height: specs.height },
  };
  const durationInFrames = computeTotalDurationInFrames(
    resolvedProject.slides,
    specs.fps,
  );

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vse-render-"));
  const wavPath = path.join(tmpDir, "timeline-sfx.wav");
  const rawVideoPath = path.join(tmpDir, "video-raw.mp4");
  const outPath = path.resolve(opts.outPath);
  fs.mkdirSync(path.dirname(outPath), { recursive: true });

  // 1. Synthesize deterministic procedural SFX WAV
  const { wavBytes, isSilent, events } = compileTimelineWav(resolvedProject.slides);
  fs.writeFileSync(wavPath, wavBytes);
  console.log(
    `→ Procedural audio compiled: ${events.length} SFX cue(s), silent=${isSilent} (${(wavBytes.byteLength / 1024).toFixed(1)} KB)`,
  );

  // 2. Register keyframes & cutouts on ephemeral loopback HTTP server
  const routes = new Map<string, string>();
  const assetKeyToRoute = new Map<string, string>();
  const cutoutKeyToRoute = new Map<string, string>();

  let manifest: Record<string, string> = {};
  if (opts.cutoutDir) {
    const manifestFile = path.join(path.resolve(opts.cutoutDir), "manifest.json");
    if (fs.existsSync(manifestFile)) {
      manifest = JSON.parse(fs.readFileSync(manifestFile, "utf-8")) as Record<
        string,
        string
      >;
    }
  }

  for (let i = 0; i < resolvedProject.slides.length; i += 1) {
    const slide = resolvedProject.slides[i];
    const absImage = path.resolve(projectDir, slide.image);
    if (!fs.existsSync(absImage)) {
      throw new Error(`Slide '${slide.id}' image not found: ${absImage}`);
    }
    const routePath = `/asset/${i}${path.extname(absImage)}`;
    routes.set(routePath, absImage);
    assetKeyToRoute.set(slide.image, routePath);

    if (opts.cutoutDir && (slide.depth_layer || slide.auto_studio)) {
      const cutoutName = manifest[slide.id] ?? `${slide.id}.png`;
      const absCutout = path.join(path.resolve(opts.cutoutDir), cutoutName);
      if (fs.existsSync(absCutout)) {
        const cutRoute = `/cutout/${i}.png`;
        routes.set(cutRoute, absCutout);
        cutoutKeyToRoute.set(slide.id, cutRoute);
      }
    }
  }

  const server = await startStaticAssetServer(routes);

  try {
    const assetMap: Record<string, string> = {};
    for (const [key, r] of assetKeyToRoute.entries()) {
      assetMap[key] = `${server.baseUrl}${r}`;
    }
    const cutoutMap: Record<string, string> = {};
    for (const [key, r] of cutoutKeyToRoute.entries()) {
      cutoutMap[key] = `${server.baseUrl}${r}`;
    }

    const inputProps: ProductVideoProps = {
      project: resolvedProject,
      variant: opts.variant,
      assetMap,
      cutoutMap,
      // Audio is mastered & muxed cleanly via FFmpeg (-14 LUFS + silent-track guard)
      audioSrc: undefined,
      showSafeZones: false,
      showGridZones: false,
    };

    const entryPoint = path.resolve(
      path.dirname(fileURLToPath(import.meta.url)),
      "../src/remotion/index.ts",
    );
    const serveUrl =
      opts.serveUrlOverride ??
      (await bundle({
        entryPoint,
        onProgress: () => {},
      }));

    const serializedInputProps: Record<string, unknown> = { ...inputProps };

    const composition = await selectComposition({
      serveUrl,
      id: "ProductVideo",
      inputProps: serializedInputProps,
    });

    console.log(
      `→ Rendering ${resolvedProject.product_slug} [${opts.variant}] (${specs.mode}: ${specs.width}x${specs.height} @ ${specs.fps}fps, ${durationInFrames} frames)...`,
    );

    await renderMedia({
      composition: {
        ...composition,
        width: specs.width,
        height: specs.height,
        fps: specs.fps,
        durationInFrames,
      },
      serveUrl,
      codec: "h264",
      pixelFormat: "yuv420p",
      crf: specs.mode === "final" ? 15 : 23,
      muted: true,
      outputLocation: rawVideoPath,
      inputProps: serializedInputProps,
    });

    // 3. FFmpeg final encoding + -14 LUFS audio mastering (with silent-track guard)
    const videoEncodeArgs =
      specs.mode === "final"
        ? [
            "-c:v",
            "libx264",
            "-profile:v",
            "high",
            "-pix_fmt",
            "yuv420p",
            "-crf",
            "17",
            "-maxrate",
            "18M",
            "-bufsize",
            "36M",
            "-preset",
            "medium",
          ]
        : [
            "-c:v",
            "libx264",
            "-profile:v",
            "high",
            "-pix_fmt",
            "yuv420p",
            "-crf",
            "24",
            "-preset",
            "veryfast",
          ];

    const audioArgs = isSilent
      ? [
          // Silent-track guard: bypass loudnorm when all SFX are set to `none`
          "-c:a",
          "aac",
          "-b:a",
          "128k",
          "-ar",
          "48000",
        ]
      : [
          "-af",
          "loudnorm=I=-14:TP=-1.0:LRA=11",
          "-c:a",
          "aac",
          "-b:a",
          "192k",
          "-ar",
          "48000",
        ];

    console.log(
      `→ Mastering MP4 via FFmpeg (${isSilent ? "silent-track guard" : "-14 LUFS / -1.0 dBTP loudnorm"}, H.264 High yuv420p +faststart)...`,
    );

    execFileSync(
      "ffmpeg",
      [
        "-y",
        "-i",
        rawVideoPath,
        "-i",
        wavPath,
        "-map",
        "0:v:0",
        "-map",
        "1:a:0",
        ...videoEncodeArgs,
        ...audioArgs,
        "-movflags",
        "+faststart",
        "-shortest",
        outPath,
      ],
      { stdio: "pipe" },
    );

    const probe = verifyOutputWithFfprobe(outPath, specs.width, specs.height);
    console.log(
      `✓ Verified MP4: ${outPath} (${probe.width}x${probe.height}, ${probe.videoCodec}/${probe.pixFmt}, ${probe.durationSec.toFixed(2)}s, ${(probe.sizeBytes / (1024 * 1024)).toFixed(2)} MB)`,
    );
    return probe;
  } finally {
    await server.close();
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

function parseCliArgs(argv: string[]): RenderVariantOptions {
  let projectPath = "";
  let variant = "en_soft" as VariantKey;
  let mode: RenderMode | undefined;
  let cutoutDir: string | undefined;
  let outPath = "";

  for (let i = 0; i < argv.length; i += 1) {
    const tok = argv[i];
    if (tok === "--project") projectPath = argv[++i] ?? "";
    else if (tok === "--variant") variant = (argv[++i] ?? "") as VariantKey;
    else if (tok === "--mode") mode = (argv[++i] ?? "") as RenderMode;
    else if (tok === "--cutout-dir") cutoutDir = argv[++i] ?? "";
    else if (tok === "--out") outPath = argv[++i] ?? "";
    else if (tok === "--help" || tok === "-h") {
      console.log(
        "Usage: npx tsx scripts/render_variant.ts --project <project.json> --variant <en_soft|en_hard|bm_soft|bm_hard> [--mode draft|final] [--cutout-dir <dir>] --out <output.mp4>",
      );
      process.exit(0);
    } else {
      throw new Error(`Unknown CLI argument: ${tok}`);
    }
  }

  if (!projectPath) throw new Error("Missing required --project <path/to/project.json>");
  if (!outPath) throw new Error("Missing required --out <output.mp4>");
  if (!VARIANT_KEYS.includes(variant)) {
    throw new Error(`Invalid --variant '${variant}'. Must be one of: ${VARIANT_KEYS.join(", ")}`);
  }
  if (mode !== undefined && mode !== "draft" && mode !== "final") {
    throw new Error(`Invalid --mode '${mode}'. Must be 'draft' or 'final'.`);
  }

  return { projectPath, variant, mode, cutoutDir, outPath };
}

const isDirectRun =
  process.argv[1] &&
  path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isDirectRun) {
  renderVariant(parseCliArgs(process.argv.slice(2))).catch((err: unknown) => {
    console.error(`✖ Render failed: ${err instanceof Error ? err.message : String(err)}`);
    process.exit(1);
  });
}
