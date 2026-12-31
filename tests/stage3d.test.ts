import { describe, expect, it } from "vitest";
import { resolveAvatarTransform } from "../src/3d/avatars/avatarTransform";
import {
  MAX_STAGE_3D_ANGLE_DEG,
  clampStage3DAngleDeg,
  computeStage3DCameraPose,
} from "../src/3d/cameraPresets";
import {
  createStarterProject,
  isStage3DSlide,
  projectNeedsDepthMaps,
  resolveStage3DConfig,
  validateProjectJson,
  type Stage3DAvatarPosition,
  type Stage3DCameraPreset,
} from "../src/schema/projectSchema";

describe("stage_3d schema, camera presets & wireframe avatar transforms", () => {
  it("validates concise type='stage_3d' slides with safe defaults and synthesizes variant copy", () => {
    const starter = createStarterProject("atlas-belt-3d", "Atlas Belt 3D");
    expect(projectNeedsDepthMaps(starter)).toBe(false);

    const with3D = validateProjectJson({
      ...starter,
      slides: [
        ...starter.slides,
        {
          id: "slide-04-3d",
          type: "stage_3d",
          image: "keyframes/02-detail.png",
          badge: "FIT CHECK",
          h1: "BUILT FOR MAX BRACE",
          sub: "10cm uniform contour",
          sfx: { enter: "sub_hit" },
        },
      ],
    });

    expect(projectNeedsDepthMaps(with3D)).toBe(true);
    const s3d = with3D.slides[3];
    expect(isStage3DSlide(s3d)).toBe(true);
    expect(s3d.type).toBe("stage_3d");
    expect(s3d.layout).toBe("stage_3d");
    expect(resolveStage3DConfig(s3d)).toEqual({
      camera_preset: "tilt_reveal",
      depth_strength: 0.35,
      avatar: "none",
      avatar_position: "behind",
    });
    expect(s3d.copy.en_soft.badge).toBe("FIT CHECK");
    expect(s3d.copy.en_soft.headline).toBe("BUILT FOR MAX BRACE");
    expect(s3d.copy.en_soft.subheadline).toBe("10cm uniform contour");
    expect(s3d.copy.bm_hard.headline).toBe("BUILT FOR MAX BRACE");
  });

  it("supports explicit stage_3d camera presets, depth_strength bounds (0.0..0.8), and avatars", () => {
    const starter = createStarterProject("hand-stage", "Grip Chalk");
    const parsed = validateProjectJson({
      ...starter,
      slides: [
        {
          id: "s-body",
          type: "stage_3d",
          image: "keyframes/01-hero.png",
          camera_preset: "orbit_gentle",
          depth_strength: 0.8,
          avatar: "wireframe_body",
          avatar_position: "behind",
          h1: "ERGONOMIC FIT",
        },
        {
          id: "s-hand",
          layout: "stage_3d",
          image: "keyframes/02-detail.png",
          camera_preset: "dolly_in",
          depth_strength: 0.0,
          avatar: "wireframe_hand",
          avatar_position: "holding",
          copy: starter.slides[0].copy,
        },
      ],
    });

    expect(resolveStage3DConfig(parsed.slides[0])).toEqual({
      camera_preset: "orbit_gentle",
      depth_strength: 0.8,
      avatar: "wireframe_body",
      avatar_position: "behind",
    });
    expect(resolveStage3DConfig(parsed.slides[1])).toEqual({
      camera_preset: "dolly_in",
      depth_strength: 0.0,
      avatar: "wireframe_hand",
      avatar_position: "holding",
    });
  });

  it("rejects out-of-range depth_strength and invalid camera_preset or avatar values", () => {
    const starter = createStarterProject("invalid-3d", "Invalid 3D");

    expect(() =>
      validateProjectJson({
        ...starter,
        slides: [
          {
            id: "bad-depth-high",
            type: "stage_3d",
            image: "keyframes/01-hero.png",
            depth_strength: 0.85,
          },
        ],
      }),
    ).toThrow();

    expect(() =>
      validateProjectJson({
        ...starter,
        slides: [
          {
            id: "bad-depth-neg",
            type: "stage_3d",
            image: "keyframes/01-hero.png",
            depth_strength: -0.1,
          },
        ],
      }),
    ).toThrow();

    expect(() =>
      validateProjectJson({
        ...starter,
        slides: [
          {
            id: "bad-preset",
            type: "stage_3d",
            image: "keyframes/01-hero.png",
            camera_preset: "spin_360",
          },
        ],
      }),
    ).toThrow();

    expect(() =>
      validateProjectJson({
        ...starter,
        slides: [
          {
            id: "bad-avatar",
            type: "stage_3d",
            image: "keyframes/01-hero.png",
            avatar: "photoreal_human",
          },
        ],
      }),
    ).toThrow();
  });

  it("clamps all stage_3d camera presets strictly within ±22° yaw/pitch deterministically", () => {
    expect(MAX_STAGE_3D_ANGLE_DEG).toBe(22);
    expect(clampStage3DAngleDeg(45)).toBe(22);
    expect(clampStage3DAngleDeg(-90)).toBe(-22);

    const presets: readonly Stage3DCameraPreset[] = [
      "tilt_reveal",
      "orbit_gentle",
      "dolly_in",
    ];
    for (const preset of presets) {
      for (let step = 0; step <= 20; step += 1) {
        const t = step / 20;
        const pose = computeStage3DCameraPose(preset, t);
        expect(Math.abs(pose.yawDeg)).toBeLessThanOrEqual(MAX_STAGE_3D_ANGLE_DEG);
        expect(Math.abs(pose.pitchDeg)).toBeLessThanOrEqual(MAX_STAGE_3D_ANGLE_DEG);
        expect(pose.distance).toBeGreaterThan(0);
        // Deterministic for same progress
        expect(computeStage3DCameraPose(preset, t)).toEqual(pose);
      }
    }
  });

  it("computes deterministic avatar transforms for wireframe_body and wireframe_hand", () => {
    const positions: readonly Stage3DAvatarPosition[] = [
      "behind",
      "holding",
      "left",
      "right",
    ];
    for (const pos of positions) {
      const body = resolveAvatarTransform("wireframe_body", pos, 0.5);
      const hand = resolveAvatarTransform("wireframe_hand", pos, 0.5);
      expect(body.scale).toBeGreaterThan(0);
      expect(hand.scale).toBeGreaterThan(0);
      expect(body.position[2]).toBeLessThan(0);
      expect(hand.position[2]).toBeLessThan(0);
    }
  });
});
