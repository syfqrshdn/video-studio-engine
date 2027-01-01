import { describe, expect, it } from "vitest";
import {
  DEFAULT_GLB_MODEL_CONFIG,
  GLB_NORMALIZED_EXTENT,
  computeAutoNormalizeScale,
  computeExplodeFactor,
  computeGlbFrameTransform,
  resolveGlbModelConfig,
} from "../src/3d/glbMath";
import {
  isStage3DSlide,
  projectNeedsCutouts,
  projectNeedsDepthMaps,
  validateProjectJson,
} from "../src/schema/projectSchema";

describe("stage_3d universal .glb product model support", () => {
  it("validates imageless stage_3d slide with model_glb and full Stage3DModelConfig", () => {
    const project = validateProjectJson({
      schema_version: "1.0",
      product_slug: "titanium-lever-buckle",
      product_name: "Titanium Lever Buckle",
      slides: [
        {
          id: "slide-glb-hero",
          type: "stage_3d",
          duration_sec: 3.5,
          camera_preset: "orbit_gentle",
          model_glb: "models/lever-buckle.glb",
          model_config: {
            scale: 1.15,
            position: [0, -0.1, 0.2],
            rotation_deg: [10, -25, 0],
            turntable_deg: 360,
            explode_strength: 0.4,
            float_amp: 0.06,
            env_intensity: 1.35,
          },
          badge: "3D CAD SPEC",
          h1: "CNC TITANIUM LEVER",
          sub: "Precision-machined locking tongue",
        },
      ],
    });

    const slide = project.slides[0];
    expect(isStage3DSlide(slide)).toBe(true);
    expect(slide.image).toBe("");
    expect(slide.depth_layer).toBe(false);
    expect(slide.model_glb).toBe("models/lever-buckle.glb");
    expect(slide.model_config?.turntable_deg).toBe(360);
    expect(slide.model_config?.explode_strength).toBe(0.4);
    expect(projectNeedsCutouts(project)).toBe(false);
    expect(projectNeedsDepthMaps(project)).toBe(false);
  });

  it("skips projectNeedsCutouts and projectNeedsDepthMaps even if image and depth_layer are also set alongside model_glb", () => {
    const project = validateProjectJson({
      schema_version: "1.0",
      product_slug: "glb-skip-check",
      product_name: "GLB Skip Check",
      slides: [
        {
          id: "slide-glb-with-fallback-img",
          layout: "stage_3d",
          image: "keyframes/fallback.png",
          depth_layer: true,
          auto_studio: true,
          model_glb: "models/product.glb",
          badge: "3D MODEL",
          h1: "REAL-TIME 3D",
        },
      ],
    });

    expect(projectNeedsCutouts(project)).toBe(false);
    expect(projectNeedsDepthMaps(project)).toBe(false);
  });

  it("rejects unknown keys inside model_config due to strict schema", () => {
    expect(() =>
      validateProjectJson({
        schema_version: "1.0",
        product_slug: "bad-model-cfg",
        product_name: "Bad Model Config",
        slides: [
          {
            id: "s1",
            type: "stage_3d",
            model_glb: "models/item.glb",
            model_config: {
              scale: 1,
              unknown_field: 123,
            },
          },
        ],
      }),
    ).toThrow();
  });

  it("auto-normalizes arbitrary bounding box sizes to ~1.95 world units", () => {
    expect(GLB_NORMALIZED_EXTENT).toBeCloseTo(1.95, 5);
    expect(computeAutoNormalizeScale(195, 80, 40)).toBeCloseTo(0.01, 6);
    expect(computeAutoNormalizeScale(0.195, 0.1, 0.05)).toBeCloseTo(10, 6);
    expect(computeAutoNormalizeScale(0, 0, 0)).toBe(1);
  });

  it("computes deterministic turntable rotation, float hover, and symmetric explode envelope", () => {
    const defaults = resolveGlbModelConfig(undefined);
    expect(defaults).toEqual(DEFAULT_GLB_MODEL_CONFIG);

    expect(computeExplodeFactor(0)).toBeCloseTo(0, 6);
    expect(computeExplodeFactor(0.5)).toBeCloseTo(1, 6);
    expect(computeExplodeFactor(1)).toBeCloseTo(0, 6);

    const cfg = {
      scale: 1.2,
      position: [0.1, -0.2, 0.3] as [number, number, number],
      rotation_deg: [15, 30, -5] as [number, number, number],
      turntable_deg: 180,
      explode_strength: 0.5,
      float_amp: 0.08,
      env_intensity: 1.4,
    };

    const t0 = computeGlbFrameTransform(0, cfg);
    const tQuarter = computeGlbFrameTransform(0.25, cfg);
    const tHalf = computeGlbFrameTransform(0.5, cfg);
    const tEnd = computeGlbFrameTransform(1, cfg);

    expect(t0.scale).toBe(1.2);
    expect(t0.rotationRad[1]).toBeCloseTo((30 * Math.PI) / 180, 6);
    expect(tHalf.rotationRad[1]).toBeCloseTo((120 * Math.PI) / 180, 6);
    expect(tEnd.rotationRad[1]).toBeCloseTo((210 * Math.PI) / 180, 6);

    // Float peaks at t = 0.25 (+float_amp) and returns to 0 at t = 0, 0.5, 1
    expect(t0.position[1]).toBeCloseTo(-0.2, 6);
    expect(tQuarter.position[1]).toBeCloseTo(-0.2 + 0.08, 6);
    expect(tHalf.position[1]).toBeCloseTo(-0.2, 6);
    expect(tEnd.position[1]).toBeCloseTo(-0.2, 6);

    // Explode peaks at t = 0.5 with exact explode_strength
    expect(t0.explodeOffset).toBeCloseTo(0, 6);
    expect(tHalf.explodeOffset).toBeCloseTo(0.5, 6);
    expect(tEnd.explodeOffset).toBeCloseTo(0, 6);
  });
});
