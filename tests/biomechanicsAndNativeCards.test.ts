import fs from "node:fs";
import path from "node:path";
import { describe, expect, it } from "vitest";
import {
  BIO_SVG_HEIGHT,
  BIO_SVG_WIDTH,
  computeBiomechanics2DPose,
  interpolateBiomechanicsKeyframes,
  resolveBiomechanicsTelemetry,
  resolveCablePulleyPoint,
  simulateDanglingStrap2D,
} from "../src/2d/biomechanicsMath";
import { computeMacroInspectState } from "../src/remotion/layouts/MacroInspectSlide";
import {
  shouldRenderNativeOutroCard,
  shouldRenderOutroCta,
} from "../src/remotion/layouts/OutroSlide";
import {
  createStarterProject,
  isBiomechanics2DSlide,
  isMacroInspectSlide,
  projectNeedsAssetPrep,
  projectNeedsCutouts,
  validateProjectJson,
} from "../src/schema/projectSchema";

describe("biomechanics_2d layout, math & schema", () => {
  it("accepts imageless biomechanics_2d slides with full biomechanics_config (side_arm & front_3_4)", () => {
    const project = validateProjectJson({
      schema_version: "1.0",
      product_slug: "cable-wrist-cuff",
      product_name: "Cable Wrist Cuff",
      slides: [
        {
          id: "bio-tricep",
          layout: "biomechanics_2d",
          image: "",
          duration_sec: 3.0,
          badge: "ZERO WRIST LOAD",
          h1: "PURE TRICEP ISOLATION",
          sub: "Direct pulley-to-cuff vector bypasses the wrist joint.",
          biomechanics_config: {
            view: "side_arm",
            keyframes: [
              { t: 0, shoulder_deg: 10, elbow_deg: 98, loop: true },
              { t: 0.5, shoulder_deg: 6, elbow_deg: 12, loop: true },
            ],
            highlight_muscle: "tricep",
            cable: { pulley: [700, 90], attach: "wrist_cuff" },
            dangling_strap: { enabled: true, length: 118 },
            telemetry: {
              wrist_badge: "WRIST JOINT: 0% LOAD",
              advantage_badge: "MOTOR UNIT RECRUITMENT ↑",
            },
          },
        },
        {
          id: "bio-delt",
          layout: "biomechanics_2d",
          duration_sec: 3.0,
          badge: "LATERAL RAISE",
          h1: "CONSTANT DELT TENSION",
          biomechanics_config: {
            view: "front_3_4",
            keyframes: [
              { t: 0, shoulder_deg: 14, elbow_deg: 16, loop: true },
              { t: 0.5, shoulder_deg: 82, elbow_deg: 14, loop: true },
            ],
            highlight_muscle: "lateral_delt",
            cable: { pulley: [0.6, 0.92], attach: "wrist_cuff" },
            dangling_strap: { enabled: true },
            telemetry: [
              { label: "WRIST JOINT: 0% LOAD", kind: "wrist" },
              { label: "MOTOR UNIT RECRUITMENT ↑", kind: "advantage" },
            ],
          },
        },
      ],
    });

    expect(project.slides).toHaveLength(2);
    expect(isBiomechanics2DSlide(project.slides[0])).toBe(true);
    expect(project.slides[0].image).toBe("");
    expect(project.slides[0].depth_layer).toBe(false);
    expect(project.slides[0].copy.en_soft.headline).toBe("PURE TRICEP ISOLATION");
    expect(projectNeedsCutouts(project)).toBe(false);
  });

  it("interpolates looping keyframes smoothly and keeps every limb joint strictly inside SVG stage bounds", () => {
    const keyframes = [
      { t: 0, shoulder_deg: 10, elbow_deg: 100, loop: true },
      { t: 0.5, shoulder_deg: 6, elbow_deg: 10, loop: true },
    ];

    const start = interpolateBiomechanicsKeyframes(keyframes, 0, "side_arm");
    const peak = interpolateBiomechanicsKeyframes(keyframes, 0.5, "side_arm");
    const end = interpolateBiomechanicsKeyframes(keyframes, 1, "side_arm");

    expect(start.elbowDeg).toBeCloseTo(100, 1);
    expect(peak.elbowDeg).toBeCloseTo(10, 1);
    expect(end.elbowDeg).toBeCloseTo(100, 1);
    expect(peak.contractionIntensity).toBeGreaterThan(start.contractionIntensity);

    for (const view of ["side_arm", "front_3_4"] as const) {
      for (let i = 0; i <= 10; i += 1) {
        const p = i / 10;
        const ang = interpolateBiomechanicsKeyframes(undefined, p, view);
        const pose = computeBiomechanics2DPose(
          view,
          ang.shoulderDeg,
          ang.elbowDeg,
          view === "front_3_4" ? "lateral_delt" : "tricep",
        );

        for (const pt of [pose.shoulder, pose.elbow, pose.wrist, pose.cuffRing, pose.handTip]) {
          expect(pt.x).toBeGreaterThan(20);
          expect(pt.x).toBeLessThan(BIO_SVG_WIDTH - 20);
          expect(pt.y).toBeGreaterThan(20);
          expect(pt.y).toBeLessThan(BIO_SVG_HEIGHT - 20);
        }
        // Cable target stays clear of torso centerline (never slices torso)
        expect(pose.cuffRing.x).toBeGreaterThan(335);
      }
    }

    const normPulley = resolveCablePulleyPoint({ pulley: [0.8, 0.1], attach: "wrist_cuff" }, "side_arm");
    expect(normPulley.x).toBeGreaterThan(600);
    expect(normPulley.y).toBeLessThan(150);
  });

  it("simulates deterministic damped pendulum sway for dangling_strap and normalizes telemetry", () => {
    const sampleAnchor = (f: number) => {
      const ang = interpolateBiomechanicsKeyframes(undefined, f / 90, "side_arm");
      return computeBiomechanics2DPose("side_arm", ang.shoulderDeg, ang.elbowDeg).cuffRing;
    };

    const runA = simulateDanglingStrap2D(45, 60, sampleAnchor, { length: 112 });
    const runB = simulateDanglingStrap2D(45, 60, sampleAnchor, { length: 112 });

    expect(runA).toEqual(runB);
    expect(Number.isFinite(runA.angleRad)).toBe(true);
    expect(Math.abs(runA.angleRad)).toBeGreaterThan(0.01);
    expect(runA.ribbonPath).toContain("Q ");
    expect(runA.centerLinePath).toContain("Q ");

    const fromObj = resolveBiomechanicsTelemetry({
      wrist_badge: "WRIST JOINT: 0% LOAD",
      advantage_badge: "MOTOR UNIT RECRUITMENT ↑",
    });
    expect(fromObj).toEqual([
      { kind: "wrist", label: "WRIST JOINT: 0% LOAD" },
      { kind: "advantage", label: "MOTOR UNIT RECRUITMENT ↑" },
    ]);

    const fromArr = resolveBiomechanicsTelemetry([
      "WRIST JOINT: 0% LOAD",
      "MOTOR UNIT RECRUITMENT ↑",
    ]);
    expect(fromArr).toHaveLength(2);
    expect(fromArr[0].kind).toBe("wrist");
    expect(fromArr[1].kind).toBe("advantage");
  });
});

describe("macro_inspect layout, rack-focus state & asset prep detection", () => {
  it("validates macro_inspect with macro_items crops and flags projectNeedsAssetPrep", () => {
    const project = validateProjectJson({
      schema_version: "1.0",
      product_slug: "hardware-macro",
      product_name: "Hardware Macro Demo",
      slides: [
        {
          id: "slide-macro",
          layout: "macro_inspect",
          image: "",
          duration_sec: 3.6,
          badge: "BUILD QUALITY",
          h1: "BUILT FOR HEAVY PULLS",
          macro_items: [
            {
              image: "keyframes/01-raw.png",
              auto_trim_screenshot: true,
              crop: [0.15, 0.2, 0.5, 0.4],
              title: "WELDED STEEL D-RING",
              detail: "4mm solid-core steel loop rated for heavy cable stacks.",
            },
            {
              image: "keyframes/02-raw.png",
              crop: [0.3, 0.3, 0.45, 0.45],
              title: "TRIPLE BOX STITCHING",
              detail: "Reinforced nylon webbing with zero-fray edge binding.",
            },
          ],
        },
      ],
    });

    expect(isMacroInspectSlide(project.slides[0])).toBe(true);
    expect(project.slides[0].macro_items).toHaveLength(2);
    expect(projectNeedsAssetPrep(project)).toBe(true);
    expect(projectNeedsCutouts(project)).toBe(false);
  });

  it("rejects macro_inspect without any macro_items", () => {
    expect(() =>
      validateProjectJson({
        schema_version: "1.0",
        product_slug: "invalid-macro",
        product_name: "Invalid Macro",
        slides: [
          {
            id: "slide-macro-empty",
            layout: "macro_inspect",
            image: "",
            duration_sec: 3.0,
          },
        ],
      }),
    ).toThrow(/macro_items/);
  });

  it("cycles cleanly through macro items and settles rack-focus blur to exact 0px", () => {
    const totalFrames = 180; // 3s @ 60fps across 3 items (60 frames each)
    const start0 = computeMacroInspectState(0, totalFrames, 3, 60);
    const settled0 = computeMacroInspectState(30, totalFrames, 3, 60);
    const settled1 = computeMacroInspectState(95, totalFrames, 3, 60);
    const settled2 = computeMacroInspectState(155, totalFrames, 3, 60);

    expect(start0.activeIndex).toBe(0);
    expect(start0.blurPx).toBeGreaterThan(0);

    expect(settled0.activeIndex).toBe(0);
    expect(settled0.blurPx).toBe(0);
    expect(settled0.flipRotateYDeg).toBe(0);

    expect(settled1.activeIndex).toBe(1);
    expect(settled1.blurPx).toBe(0);

    expect(settled2.activeIndex).toBe(2);
    expect(settled2.blurPx).toBe(0);
  });
});

describe("imageless native dark-mode outro & backwards compatibility", () => {
  it("allows layout: outro with image: '' and optional outro_card sizing config", () => {
    const project = validateProjectJson({
      schema_version: "1.0",
      product_slug: "native-outro-demo",
      product_name: "Native Outro Demo",
      closing_style: "yellow_basket_cue",
      slides: [
        {
          id: "slide-outro",
          layout: "outro",
          image: "",
          duration_sec: 3.0,
          outro_card: {
            graphic: "wrist_measure",
            range_label: "WRIST CIRCUMFERENCE",
            range_value: "14 – 23 CM",
            fit_note: "Micro-adjust neoprene cuff · Sold in pairs",
          },
          copy: {
            en_soft: {
              badge: "SIZE & FIT",
              headline: "ONE SIZE. LOCKED FIT.",
              spec_pills: ["7mm Neoprene", "Welded D-Ring", "Pair Included"],
              cta_label: "Check specs below",
            },
            en_hard: {
              badge: "READY STOCK",
              headline: "UPGRADE YOUR CABLE DAY",
              spec_pills: ["14–23cm Fit", "Heavy Duty D-Ring"],
              promo_pill: "SHIPS TODAY",
              cta_label: "Tap Yellow Basket",
            },
            bm_soft: {
              badge: "SAIZ & PADANAN",
              headline: "SATU SAIZ. PADANAN KEMAS.",
              spec_pills: ["Neoprena 7mm", "D-Ring Keluli"],
              cta_label: "",
            },
            bm_hard: {
              badge: "STOK SEDIA",
              headline: "NAIK TARAF LATIHAN KABEL",
              cta_label: "Tekan Beg Kuning",
            },
          },
        },
      ],
    });

    const outro = project.slides[0];
    expect(outro.image).toBe("");
    expect(outro.depth_layer).toBe(false);
    expect(projectNeedsCutouts(project)).toBe(false);
    expect(shouldRenderNativeOutroCard(true, outro.outro_card)).toBe(true);
    expect(shouldRenderNativeOutroCard(false, undefined)).toBe(false);
    expect(shouldRenderOutroCta(outro.copy.bm_soft.cta_label)).toBe(false);
    expect(shouldRenderOutroCta(outro.copy.en_hard.cta_label)).toBe(true);
  });

  it("preserves 100% backwards compatibility with existing v1.0 fixture and starter project", () => {
    const fixturePath = path.resolve("fixtures/sample-product/project.json");
    const raw = JSON.parse(fs.readFileSync(fixturePath, "utf-8")) as unknown;
    const parsedFixture = validateProjectJson(raw);
    expect(parsedFixture.slides.length).toBeGreaterThanOrEqual(3);

    const starter = createStarterProject("belt-demo", "Belt Demo");
    expect(starter.slides.length).toBe(3);
  });
});
