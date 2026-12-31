import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { clampTiltDegrees, MAX_TILT_DEG } from "../src/presets/motionPresets";
import {
  computeTotalDurationInFrames,
  createStarterProject,
  expandRenderTargets,
  projectNeedsCutouts,
  resolveRenderSpecs,
  resolveSlideCinemaFx,
  validateProjectJson,
} from "../src/schema/projectSchema";

describe("projectSchema v1 & variant matrix", () => {
  it("validates fixtures/sample-product/project.json cleanly", () => {
    const raw = JSON.parse(
      fs.readFileSync(path.resolve("fixtures/sample-product/project.json"), "utf-8"),
    ) as unknown;
    const parsed = validateProjectJson(raw);
    expect(parsed.schema_version).toBe("1.0");
    expect(parsed.product_slug).toBe("sample-product");
    expect(parsed.slides).toHaveLength(3);
    expect(projectNeedsCutouts(parsed)).toBe(true);
  });

  it("rejects invalid schema_version and invalid product_slug", () => {
    const starter = createStarterProject("valid-slug", "Valid Product");
    expect(() =>
      validateProjectJson({ ...starter, schema_version: "2.0" }),
    ).toThrow();
    expect(() =>
      validateProjectJson({ ...starter, product_slug: "Invalid Slug!" }),
    ).toThrow();
  });

  it("expands render_targets for 'all', subsets, and deduplicates in canonical order", () => {
    expect(expandRenderTargets(["all"])).toEqual([
      "en_soft",
      "en_hard",
      "bm_soft",
      "bm_hard",
    ]);
    expect(expandRenderTargets(["bm_hard", "en_soft", "bm_hard"])).toEqual([
      "en_soft",
      "bm_hard",
    ]);
    expect(expandRenderTargets(["en_hard", "all"])).toEqual([
      "en_soft",
      "en_hard",
      "bm_soft",
      "bm_hard",
    ]);
  });

  it("resolves draft (720x1280@30fps) and final (1080x1920@60fps) specs accurately", () => {
    const project = createStarterProject("demo", "Demo");
    expect(resolveRenderSpecs(project, "final")).toEqual({
      mode: "final",
      fps: 60,
      width: 1080,
      height: 1920,
    });
    expect(resolveRenderSpecs(project, "draft")).toEqual({
      mode: "draft",
      fps: 30,
      width: 720,
      height: 1280,
    });
  });

  it("disables all cinema_fx automatically under clean_camera unless overridden per slide", () => {
    const project = createStarterProject("demo", "Demo");
    const slide = project.slides[0];
    const cleanFx = resolveSlideCinemaFx(slide, "clean_camera");
    expect(cleanFx).toEqual({
      tilt_3d: false,
      light_sweep: false,
      rack_focus: false,
      micro_shake: false,
      whip_cut: false,
    });

    const overridden = resolveSlideCinemaFx(
      { ...slide, cinema_fx: { light_sweep: true } },
      "clean_camera",
    );
    expect(overridden.light_sweep).toBe(true);
    expect(overridden.tilt_3d).toBe(false);
  });

  it("computes exact frame totals and clamps 3D tilt strictly <= 4 deg", () => {
    const project = createStarterProject("demo", "Demo");
    const frames60 = computeTotalDurationInFrames(project.slides, 60);
    expect(frames60).toBe(Math.round(2.8 * 60) + Math.round(3.0 * 60) + Math.round(2.8 * 60));

    expect(MAX_TILT_DEG).toBe(4);
    expect(clampTiltDegrees(12)).toBe(4);
    expect(clampTiltDegrees(-9.5)).toBe(-4);
    expect(clampTiltDegrees(2.25)).toBe(2.25);
  });

  it("allows empty or omitted cta_label and empty/omitted depth_text when depth_layer is false", () => {
    const starter = createStarterProject("belt-demo", "Atlas Belt");
    const updated = validateProjectJson({
      ...starter,
      slides: starter.slides.map((slide, idx) =>
        idx === starter.slides.length - 1
          ? {
              ...slide,
              depth_layer: false,
              copy: {
                en_soft: { ...slide.copy.en_soft, cta_label: "", depth_text: "" },
                en_hard: {
                  badge: slide.copy.en_hard.badge,
                  headline: slide.copy.en_hard.headline,
                  subheadline: slide.copy.en_hard.subheadline,
                },
                bm_soft: { ...slide.copy.bm_soft, cta_label: "", depth_text: "" },
                bm_hard: {
                  badge: slide.copy.bm_hard.badge,
                  headline: slide.copy.bm_hard.headline,
                },
              },
            }
          : slide,
      ),
    });

    const lastSlide = updated.slides[updated.slides.length - 1];
    expect(lastSlide.depth_layer).toBe(false);
    expect(lastSlide.copy.en_soft.cta_label).toBe("");
    expect(lastSlide.copy.en_soft.depth_text).toBe("");
    expect(lastSlide.copy.en_hard.cta_label).toBeUndefined();
    expect(lastSlide.copy.en_hard.depth_text).toBeUndefined();
  });
});
