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

  // Build a fast 1.0-second (0.5s 2D hero_hook + 0.5s 3D stage_3d = 60 frames @ 60fps) smoke project
  const heroSlide = {
    ...fixture.slides[0],
    duration_sec: 0.5,
    depth_layer: false,
  };
  const stage3dSlide = {
    id: "slide-02-stage3d",
    type: "stage_3d" as const,
    image: fixture.slides[1].image,
    duration_sec: 0.5,
    depth_layer: false,
    camera_preset: "tilt_reveal" as const,
    depth_strength: 0.35,
    avatar: "wireframe_body" as const,
    avatar_position: "behind" as const,
    badge: "3D STAGE",
    h1: "2.5D DEPTH MESH",
    sub: "CPU WebGL smoke verification",
    sfx: { enter: "metallic_snap" as const, accent: "none" as const, exit: "none" as const },
  };

  const tmpDir = fs.mkdtempSync(path.join(os.tmpdir(), "vse-smoke-"));
  const depthDir = path.join(tmpDir, "depth_maps");
  fs.mkdirSync(depthDir, { recursive: true });
  const fixtureDir = path.dirname(fixturePath);
  const tmpProjectPath = path.join(tmpDir, "project.json");

  // Seed a temporary PNG depth map for the stage_3d smoke slide
  const sampleDepthSrc = path.resolve(fixtureDir, fixture.slides[1].image);
  const depthFileName = `${stage3dSlide.id}.png`;
  fs.copyFileSync(sampleDepthSrc, path.join(depthDir, depthFileName));
  fs.writeFileSync(
    path.join(depthDir, "manifest.json"),
    JSON.stringify({ [stage3dSlide.id]: depthFileName }, null, 2),
  );

  // Resolve image paths relative to tmpProjectPath and validate via ProjectSchema
  const patchedProject = validateProjectJson({
    ...fixture,
    render_mode: "final",
    slides: [heroSlide, stage3dSlide].map((s) => ({
      ...s,
      image: path.relative(tmpDir, path.resolve(fixtureDir, s.image)),
    })),
  });
  fs.writeFileSync(tmpProjectPath, JSON.stringify(patchedProject, null, 2));

  const outMp4 = path.resolve("out/smoke-test.mp4");
  try {
    const probe = await renderVariant({
      projectPath: tmpProjectPath,
      variant: "en_soft",
      mode: "final",
      depthDir,
      gl: "angle",
      outPath: outMp4,
    });
    console.log(
      `✓ Smoke render PASSED (2D + stage_3d WebGL): ${probe.width}x${probe.height} ${probe.videoCodec}/${probe.pixFmt} (${probe.durationSec.toFixed(2)}s, audio=${probe.hasAudio})`,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err: unknown) => {
  console.error(`✖ Smoke render FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
