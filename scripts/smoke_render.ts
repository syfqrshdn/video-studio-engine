#!/usr/bin/env tsx
/**
 * End-to-End 60fps Smoke Render Verification (`scripts/smoke_render.ts`).
 *
 * Renders a deterministic 1-second (60 frames @ 60fps, 1080x1920) clip from
 * `fixtures/sample-product/project.json` through the full Remotion + FFmpeg
 * `-14 LUFS` pipeline and verifies streams via `ffprobe`.
 */

import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { validateProjectJson } from "../src/schema/projectSchema";
import { renderVariant } from "./render_variant";

async function main() {
  const fixturePath = path.resolve("fixtures/sample-product/project.json");
  const raw = JSON.parse(fs.readFileSync(fixturePath, "utf-8")) as unknown;
  const fixture = validateProjectJson(raw);

  // Build a fast 1.0-second (2 x 0.5s slides = 60 frames @ 60fps) smoke project
  const smokeProject = {
    ...fixture,
    render_mode: "final" as const,
    slides: fixture.slides.slice(0, 2).map((s) => ({
      ...s,
      duration_sec: 0.5,
      depth_layer: false,
    })),
  };

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vse-smoke-"));
  const fixtureDir = path.dirname(fixturePath);
  const tmpProjectPath = path.join(tmpDir, "project.json");

  // Resolve image paths relative to tmpProjectPath
  const patchedProject = {
    ...smokeProject,
    slides: smokeProject.slides.map((s) => ({
      ...s,
      image: path.relative(tmpDir, path.resolve(fixtureDir, s.image)),
    })),
  };
  fs.writeFileSync(tmpProjectPath, JSON.stringify(patchedProject, null, 2));

  const outMp4 = path.resolve("out/smoke-test.mp4");
  try {
    const probe = await renderVariant({
      projectPath: tmpProjectPath,
      variant: "en_soft",
      mode: "final",
      outPath: outMp4,
    });
    console.log(
      `✓ Smoke render PASSED: ${probe.width}x${probe.height} ${probe.videoCodec}/${probe.pixFmt} (${probe.durationSec.toFixed(2)}s, audio=${probe.hasAudio})`,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err: unknown) => {
  console.error(`✖ Smoke render FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
