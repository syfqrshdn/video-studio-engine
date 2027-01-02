import { describe, expect, it } from "vitest";
import {
  COMMERCIAL_STUDIO_BACKDROP_GRADIENT,
  COMMERCIAL_STUDIO_BG_INNER,
  COMMERCIAL_STUDIO_BG_OUTER,
  DEFAULT_GLB_MODEL_CONFIG,
  GLB_NORMALIZED_EXTENT,
  computeAutoNormalizeScale,
  computeExplodeFactor,
  computeGlbFrameTransform,
  computeMacroZoomMultiplier,
  computeStudioSpecularSweep,
  computeWeightedCenter3D,
  resolveGlbModelConfig,
} from "../src/3d/glbMath";
import { resolveOutroSizingRange } from "../src/remotion/layouts/OutroSlide";
import {
  isStage3DSlide,
  projectNeedsCutouts,
  projectNeedsDepthMaps,
  validateProjectJson,
} from "../src/schema/projectSchema";

describe("stage_3d universal .glb product model & commercial studio support", () => {
  it("validates imageless stage_3d slide with model_glb and full Stage3DModelConfig including framing_mode, focus_offset & macro_zoom", () => {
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
            env_intensity: 1.5,
            focus_offset: [0.08, -0.05, 0],
            framing_mode: "center_mass",
            macro_zoom: 1.45,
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
    expect(slide.model_config?.framing_mode).toBe("center_mass");
    expect(slide.model_config?.focus_offset).toEqual([0.08, -0.05, 0]);
    expect(slide.model_config?.macro_zoom).toBe(1.45);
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

  it("centers asymmetrical products by weighted geometry mass and supports focus_offset & macro_zoom", () => {
    expect(COMMERCIAL_STUDIO_BG_OUTER).toBe("#0D1117");
    expect(COMMERCIAL_STUDIO_BG_INNER).toBe("#161B22");
    expect(COMMERCIAL_STUDIO_BACKDROP_GRADIENT).toContain("#161B22");
    expect(COMMERCIAL_STUDIO_BACKDROP_GRADIENT).toContain("#0D1117");

    // Bulky cuff at x=0 (weight 90) + long thin strap tail at x=10 (weight 10)
    // Bounding box center would be x=5, whereas mass center stays near the hero at x=1.0
    const massCenter = computeWeightedCenter3D([
      { x: 0, y: 0, z: 0, weight: 90 },
      { x: 10, y: 0, z: 0, weight: 10 },
    ]);
    expect(massCenter[0]).toBeCloseTo(1.0, 5);
    expect(massCenter[0]).toBeLessThan(2.5);

    expect(GLB_NORMALIZED_EXTENT).toBeCloseTo(1.95, 5);
    expect(computeAutoNormalizeScale(195, 80, 40)).toBeCloseTo(0.01, 6);
    expect(computeAutoNormalizeScale(0.195, 0.1, 0.05)).toBeCloseTo(10, 6);
    expect(computeAutoNormalizeScale(0, 0, 0)).toBe(1);

    // Macro zoom smoothly eases from 1.0 -> macro_zoom
    expect(computeMacroZoomMultiplier(0, 1.5)).toBeCloseTo(1.0, 6);
    expect(computeMacroZoomMultiplier(0.5, 1.5)).toBeCloseTo(1.25, 6);
    expect(computeMacroZoomMultiplier(1, 1.5)).toBeCloseTo(1.5, 6);
    expect(computeMacroZoomMultiplier(0.5, 1)).toBe(1);

    // Deterministic specular light sweep glides from left to right and peaks at midpoint
    const s0 = computeStudioSpecularSweep(0);
    const sMid = computeStudioSpecularSweep(0.5);
    const s1 = computeStudioSpecularSweep(1);
    expect(s0.position[0]).toBeLessThan(0);
    expect(sMid.position[0]).toBeCloseTo(0, 4);
    expect(s1.position[0]).toBeGreaterThan(0);
    expect(sMid.intensity).toBeGreaterThan(s0.intensity);
    expect(sMid.intensity).toBeGreaterThan(s1.intensity);
  });

  it("computes deterministic turntable rotation, float hover, focus_offset, macro_zoom, and symmetric explode envelope", () => {
    const defaults = resolveGlbModelConfig(undefined);
    expect(defaults).toEqual(DEFAULT_GLB_MODEL_CONFIG);
    expect(defaults.framing_mode).toBe("center_mass");
    expect(defaults.macro_zoom).toBe(1);

    expect(computeExplodeFactor(0)).toBeCloseTo(0, 6);
    expect(computeExplodeFactor(0.5)).toBeCloseTo(1, 6);
    expect(computeExplodeFactor(1)).toBe(0);

    const cfg = {
      scale: 1.2,
      position: [0.1, -0.2, 0.3] as [number, number, number],
      focus_offset: [-0.05, 0.04, 0] as [number, number, number],
      rotation_deg: [15, 30, -5] as [number, number, number],
      turntable_deg: 180,
      explode_strength: 0.5,
      float_amp: 0.08,
      macro_zoom: 1.5,
      env_intensity: 1.5,
    };

    const t0 = computeGlbFrameTransform(0, cfg);
    const tQuarter = computeGlbFrameTransform(0.25, cfg);
    const tHalf = computeGlbFrameTransform(0.5, cfg);
    const tEnd = computeGlbFrameTransform(1, cfg);

    expect(t0.scale).toBeCloseTo(1.2, 6);
    expect(tHalf.scale).toBeCloseTo(1.2 * 1.25, 6);
    expect(tEnd.scale).toBeCloseTo(1.2 * 1.5, 6);

    expect(t0.rotationRad[1]).toBeCloseTo((30 * Math.PI) / 180, 6);
    expect(tHalf.rotationRad[1]).toBeCloseTo((120 * Math.PI) / 180, 6);
    expect(tEnd.rotationRad[1]).toBeCloseTo((210 * Math.PI) / 180, 6);

    // Position includes focus_offset + float
    expect(t0.position[0]).toBeCloseTo(0.05, 6);
    expect(t0.position[1]).toBeCloseTo(-0.16, 6);
    expect(tQuarter.position[1]).toBeCloseTo(-0.16 + 0.08, 6);
    expect(tHalf.position[1]).toBeCloseTo(-0.16, 6);
    expect(tEnd.position[1]).toBeCloseTo(-0.16, 6);

    // Explode peaks at t = 0.5 with exact explode_strength
    expect(t0.explodeOffset).toBeCloseTo(0, 6);
    expect(tHalf.explodeOffset).toBeCloseTo(0.5, 6);
    expect(tEnd.explodeOffset).toBe(0);
  });
});

describe("hybrid video-clip slides & outro sizing bug fix", () => {
  it("allows imageless video-clip slides on hero_hook, callout_pointers, comparison_split, spec_pills, and outro, and skips cutouts/depth", () => {
    const project = validateProjectJson({
      schema_version: "1.0",
      product_slug: "hybrid-video-demo",
      product_name: "Hybrid Video Demo",
      slides: [
        {
          id: "v1-hero",
          layout: "hero_hook",
          video: "clips/01-hook.mp4",
          duration_sec: 3.0,
          badge: "REAL MOTION",
          h1: "ZERO WRIST STRAIN",
        },
        {
          id: "v2-callouts",
          layout: "callout_pointers",
          video: "clips/02-detail.webm",
          duration_sec: 3.0,
          h1: "REINFORCED HARDWARE",
        },
        {
          id: "v3-compare",
          layout: "comparison_split",
          video: "clips/03-compare.mp4",
          duration_sec: 3.0,
          h1: "SIDE BY SIDE",
        },
        {
          id: "v4-specs",
          layout: "spec_pills",
          video: "clips/04-specs.mp4",
          duration_sec: 3.0,
          h1: "PRO SPECS",
        },
        {
          id: "v5-outro",
          layout: "outro",
          video: "clips/05-outro.mp4",
          duration_sec: 3.0,
          h1: "TAP YELLOW BASKET",
        },
      ],
    });

    expect(project.slides).toHaveLength(5);
    for (const s of project.slides) {
      expect(s.image).toBe("");
      expect(s.depth_layer).toBe(false);
      expect(s.video).toBeTruthy();
    }
    expect(projectNeedsCutouts(project)).toBe(false);
    expect(projectNeedsDepthMaps(project)).toBe(false);
  });

  it("rejects video field on unsupported layouts like biomechanics_2d", () => {
    expect(() =>
      validateProjectJson({
        schema_version: "1.0",
        product_slug: "invalid-video-layout",
        product_name: "Invalid Video Layout",
        slides: [
          {
            id: "bad-vid",
            layout: "biomechanics_2d",
            video: "clips/demo.mp4",
            duration_sec: 3.0,
          },
        ],
      }),
    ).toThrow(/video clip slides are supported/);
  });

  it("never falls back to hardcoded '14 – 23 CM' or 'S – XXL' when outro_card omits sizing values", () => {
    const empty = resolveOutroSizingRange(undefined);
    expect(empty.rangeLabel).toBe("");
    expect(empty.rangeValue).toBe("");
    expect(empty.fitNote).toBe("");
    expect(empty.hasSizingText).toBe(false);

    const graphicOnly = resolveOutroSizingRange({ graphic: "wrist_measure" });
    expect(graphicOnly.rangeValue).toBe("");
    expect(graphicOnly.rangeValue).not.toContain("14");
    expect(graphicOnly.hasSizingText).toBe(false);

    const explicit = resolveOutroSizingRange({
      graphic: "wrist_measure",
      range_label: "STRAP LENGTH",
      range_value: "38 CM",
      fit_note: "Fits all cable carabiners",
    });
    expect(explicit.rangeLabel).toBe("STRAP LENGTH");
    expect(explicit.rangeValue).toBe("38 CM");
    expect(explicit.fitNote).toBe("Fits all cable carabiners");
    expect(explicit.hasSizingText).toBe(true);
  });
});
