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

  // Build a fast 2.5-second (5 x 0.5s = 150 frames @ 60fps) smoke project exercising
  // 2D hero_hook, 3D stage_3d, 2D SVG biomechanics_2d, 2.5D macro_inspect, and imageless outro.
  const heroSlide = {
    ...fixture.slides[0],
    duration_sec: 0.5,
    depth_layer: false,
    hooks: ["SMOKE HOOK A", "SMOKE HOOK B"],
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
    rig_keyframes: [
      { t: 0, loop: true, joints: { shoulderR: [0, 0, -15], elbowR: -80 } },
      { t: 0.5, loop: true, joints: { shoulderR: [0, 0, 20], elbowR: -10 } },
    ],
    highlight_zones: ["tricep" as const, { zone: "wrist" as const, tone: "locked" as const }],
    props: [
      { type: "cable" as const, anchor: "wristR" as const, from: [0.9, 1.8, -0.3] as [number, number, number] },
      { type: "dangling_strap" as const, anchor: "wristR" as const, length: 0.5, segments: 8 },
    ],
    badge: "3D STAGE",
    h1: "2.5D DEPTH MESH",
    sub: "CPU WebGL smoke verification",
    sfx: { enter: "metallic_snap" as const, accent: "none" as const, exit: "none" as const },
  };
  const bio2dSlide = {
    id: "slide-03-bio2d",
    layout: "biomechanics_2d" as const,
    image: "",
    duration_sec: 0.5,
    badge: "BIOMECHANICS",
    h1: "ZERO WRIST LOAD",
    sub: "Pure tricep extension vector",
    biomechanics_config: {
      view: "side_arm" as const,
      keyframes: [
        { t: 0, shoulder_deg: 10, elbow_deg: 98, loop: true },
        { t: 0.5, shoulder_deg: 6, elbow_deg: 12, loop: true },
      ],
      highlight_muscle: "tricep" as const,
      cable: { pulley: [706, 88] as [number, number], attach: "wrist_cuff" as const },
      dangling_strap: { enabled: true, length: 112 },
      telemetry: {
        wrist_badge: "WRIST JOINT: 0% LOAD",
        advantage_badge: "MOTOR UNIT RECRUITMENT ↑",
      },
    },
  };
  const macroInspectSlide = {
    id: "slide-04-macro",
    layout: "macro_inspect" as const,
    image: "",
    duration_sec: 0.5,
    badge: "MACRO INSPECT",
    h1: "BUILT FOR HEAVY SETS",
    macro_items: [
      {
        image: fixture.slides[0].image,
        title: "WELDED STEEL D-RING",
        detail: "Solid-core hardware built for heavy stacks.",
      },
      {
        image: fixture.slides[1].image,
        title: "7MM NEOPRENE CUFF",
        detail: "Zero-slip comfort under full tension.",
      },
    ],
  };
  const nativeOutroSlide = {
    id: "slide-05-outro",
    layout: "outro" as const,
    image: "",
    duration_sec: 0.5,
    badge: "SIZE & FIT",
    h1: "LOCKED IN EVERY REP",
    sub: "Adjustable fit · Ready stock",
    outro_card: {
      graphic: "wrist_measure" as const,
      range_label: "WRIST CIRCUMFERENCE",
      range_value: "14 – 23 CM",
      fit_note: "Sold in pairs · Heavy-duty Velcro",
    },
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

  const relFixtureImg = (imgRel: string) =>
    path.relative(tmpDir, path.resolve(fixtureDir, imgRel));

  // Resolve image paths relative to tmpProjectPath and validate via ProjectSchema
  const patchedProject = validateProjectJson({
    ...fixture,
    render_mode: "final",
    slides: [
      { ...heroSlide, image: relFixtureImg(heroSlide.image) },
      { ...stage3dSlide, image: relFixtureImg(stage3dSlide.image) },
      bio2dSlide,
      {
        ...macroInspectSlide,
        macro_items: macroInspectSlide.macro_items.map((item) => ({
          ...item,
          image: relFixtureImg(item.image),
        })),
      },
      nativeOutroSlide,
    ],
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
      hookIndex: 1,
      outPath: outMp4,
    });
    console.log(
      `✓ Smoke render PASSED (2D + stage_3d + biomechanics_2d + macro_inspect + imageless outro): ${probe.width}x${probe.height} ${probe.videoCodec}/${probe.pixFmt} (${probe.durationSec.toFixed(2)}s, audio=${probe.hasAudio})`,
    );
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

main().catch((err: unknown) => {
  console.error(`✖ Smoke render FAILED: ${err instanceof Error ? err.message : String(err)}`);
  process.exit(1);
});
