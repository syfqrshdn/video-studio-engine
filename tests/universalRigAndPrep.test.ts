import { describe, expect, it } from "vitest";
import {
  HIGHLIGHT_ALIGNED_COLOR,
  HIGHLIGHT_STRAIN_COLOR,
  computeRigAnchorWorldPositions,
  interpolateRigKeyframes,
  resolveHighlightZoneMap,
  simulateDanglingStrap,
} from "../src/3d/rigKinematics";
import {
  applyHookToProject,
  createStarterProject,
  extractProjectHooks,
  projectNeedsAssetPrep,
  projectNeedsCutouts,
  projectNeedsDepthMaps,
  validateProjectJson,
  type RigKeyframe,
} from "../src/schema/projectSchema";

describe("universal wireframe rig, split_comparison, auto-prep & A/B hooks", () => {
  it("validates rig_keyframes, highlight_zones, and schematic props on stage_3d slides", () => {
    const starter = createStarterProject("cuff-demo", "Cable Wrist Cuff");
    const parsed = validateProjectJson({
      ...starter,
      slides: [
        {
          id: "slide-rig-01",
          type: "stage_3d",
          image: "keyframes/01-hero.png",
          avatar: "wireframe_body",
          avatar_position: "behind",
          rig_keyframes: [
            {
              t: 0,
              loop: true,
              joints: {
                spine: [0, 0, 0],
                shoulderR: [-15, 0, -20],
                elbowR: -85,
                wristR: [0, 0, 0],
              },
            },
            {
              t: 0.5,
              loop: true,
              joints: {
                spine: [4, 0, 0],
                shoulderR: [-10, 0, -15],
                elbowR: -10,
                wristR: [5, 0, 0],
              },
            },
          ],
          highlight_zones: [
            "tricep",
            { zone: "wrist", tone: "locked" },
            { zone: "lower_back", tone: "strain" },
          ],
          props: [
            { type: "cable", anchor: "wristR", from: [0.9, 1.8, -0.3] },
            { type: "dangling_strap", anchor: "wristR", length: 0.55, segments: 10 },
            { type: "belt", anchor: "waist" },
            { type: "bar", anchor: "handL", length: 0.8 },
            { type: "box", anchor: "world", position: [0, -1.2, -0.8] },
            { type: "cylinder", anchor: "world", position: [1.1, 1.7, -0.4] },
          ],
          badge: "CUFF MODE",
          h1: "ZERO WRIST STRAIN",
          sub: "Direct line of pull through forearm",
        },
      ],
    });

    const slide = parsed.slides[0];
    expect(slide.rig_keyframes).toHaveLength(2);
    expect(slide.highlight_zones).toHaveLength(3);
    expect(slide.props).toHaveLength(6);
    expect(projectNeedsDepthMaps(parsed)).toBe(true);
  });

  it("interpolates rig_keyframes smoothly with loop:true and resolves highlight colors", () => {
    const kfs: RigKeyframe[] = [
      { t: 0, loop: true, joints: { elbowR: -90, shoulderR: [0, 0, -10] } },
      { t: 0.5, loop: true, joints: { elbowR: 0, shoulderR: [0, 0, -40] } },
    ];

    const startPose = interpolateRigKeyframes(kfs, 0);
    const midPose = interpolateRigKeyframes(kfs, 0.25);
    const peakPose = interpolateRigKeyframes(kfs, 0.5);
    const wrapMidPose = interpolateRigKeyframes(kfs, 0.75);
    const endPose = interpolateRigKeyframes(kfs, 1.0);

    expect(startPose.elbowR[0]).toBeCloseTo(-90, 4);
    expect(midPose.elbowR[0]).toBeCloseTo(-45, 2);
    expect(peakPose.elbowR[0]).toBeCloseTo(0, 4);
    // Looping back smoothly from t=0.5 -> t=1.0 returns toward t=0
    expect(wrapMidPose.elbowR[0]).toBeCloseTo(-45, 2);
    expect(endPose.elbowR[0]).toBeCloseTo(-90, 4);

    const hl = resolveHighlightZoneMap([
      "tricep",
      { zone: "wrist", tone: "locked" },
      { zone: "lateral_delt", tone: "strain" },
    ]);
    expect(hl.tricepL.color).toBe(HIGHLIGHT_STRAIN_COLOR);
    expect(hl.tricepR.color).toBe(HIGHLIGHT_STRAIN_COLOR);
    expect(hl.wristL.color).toBe(HIGHLIGHT_ALIGNED_COLOR);
    expect(hl.wristR.color).toBe(HIGHLIGHT_ALIGNED_COLOR);
    expect(hl.lateral_deltL.color).toBe(HIGHLIGHT_STRAIN_COLOR);
    expect(hl.lateral_deltR.color).toBe(HIGHLIGHT_STRAIN_COLOR);
  });

  it("simulates dangling_strap deterministically via damped pendulum math reacting to joint motion", () => {
    const root = {
      position: [0, 0, 0] as const,
      rotation: [0, 0, 0] as const,
      scale: 1,
    };
    const kfs: RigKeyframe[] = [
      { t: 0, joints: { shoulderR: [0, 0, -10], elbowR: [-80, 0, 0] } },
      { t: 0.4, joints: { shoulderR: [0, 0, 45], elbowR: [-10, 0, 0] } },
      { t: 1.0, joints: { shoulderR: [0, 0, 45], elbowR: [-10, 0, 0] } },
    ];
    const sampleWrist = (frame: number) => {
      const t = Math.max(0, Math.min(1, frame / 60));
      const pose = interpolateRigKeyframes(kfs, t);
      return computeRigAnchorWorldPositions(pose, root).wristR;
    };

    const simAtRest = simulateDanglingStrap(0, 60, sampleWrist, { segments: 8 });
    expect(simAtRest.points).toHaveLength(9);
    expect(simAtRest.angleX).toBe(0);

    const simDuringSwing = simulateDanglingStrap(18, 60, sampleWrist, { segments: 8 });
    const simRepeat = simulateDanglingStrap(18, 60, sampleWrist, { segments: 8 });
    // Bit-identical deterministic output across repeat evaluations (zero render jitter)
    expect(simDuringSwing).toEqual(simRepeat);
    // Joint motion induces genuine pendulum deflection
    expect(Math.abs(simDuringSwing.angleX) + Math.abs(simDuringSwing.angleZ)).toBeGreaterThan(
      0.01,
    );
    // Anchor point matches exact moving wrist world position
    expect(simDuringSwing.points[0]).toEqual(sampleWrist(18));
  });

  it("validates stage_3d split_comparison mode without requiring a background photo", () => {
    const starter = createStarterProject("split-demo", "Wrist Cuff");
    const parsed = validateProjectJson({
      ...starter,
      slides: [
        {
          id: "slide-split-3d",
          type: "stage_3d",
          depth_layer: false,
          badge: "BIOMECHANICS",
          h1: "BAR GRIP VS CUFF",
          split_comparison: {
            enabled: true,
            left: {
              label: "WITHOUT CUFF",
              bottom_label: "Wrist Fatigue",
              tone: "strain",
              avatar: "wireframe_body",
              highlight_zones: [{ zone: "wrist", tone: "strain" }],
              props: [{ type: "cable", anchor: "handR", from: [-0.2, 1.4, -0.3] }],
            },
            right: {
              label: "WITH CUFF",
              bottom_label: "Direct Isolation",
              tone: "aligned",
              avatar: "wireframe_body",
              highlight_zones: [
                { zone: "tricep", tone: "aligned" },
                { zone: "wrist", tone: "locked" },
              ],
              props: [{ type: "dangling_strap", anchor: "wristR" }],
            },
          },
        },
      ],
    });

    expect(parsed.slides[0].split_comparison?.enabled).toBe(true);
    expect(parsed.slides[0].image).toBe("");
    // Pure wireframe split_comparison needs neither depth maps nor cutouts
    expect(projectNeedsDepthMaps(parsed)).toBe(false);
    expect(projectNeedsCutouts(parsed)).toBe(false);
  });

  it("validates auto_trim_screenshot, normalized crop bounds, and Slide 1 A/B hooks", () => {
    const starter = createStarterProject("prep-hooks", "Macro Detail Demo");
    expect(projectNeedsAssetPrep(starter)).toBe(false);
    expect(extractProjectHooks(starter)).toEqual([]);

    const withPrepAndHooks = validateProjectJson({
      ...starter,
      slides: [
        {
          ...starter.slides[0],
          auto_trim_screenshot: true,
          hooks: [
            "STOP LETTING WRISTS FAIL FIRST.",
            "ISOLATE TRICEPS IN 1 SECOND.",
          ],
        },
        {
          ...starter.slides[1],
          crop: [0.15, 0.2, 0.6, 0.5],
        },
        starter.slides[2],
      ],
    });

    expect(projectNeedsAssetPrep(withPrepAndHooks)).toBe(true);
    expect(extractProjectHooks(withPrepAndHooks)).toEqual([
      "STOP LETTING WRISTS FAIL FIRST.",
      "ISOLATE TRICEPS IN 1 SECOND.",
    ]);

    const hook2 = applyHookToProject(withPrepAndHooks, 1);
    expect(hook2.slides[0].copy.en_soft.headline).toBe("ISOLATE TRICEPS IN 1 SECOND.");
    expect(hook2.slides[0].copy.bm_hard.headline).toBe("ISOLATE TRICEPS IN 1 SECOND.");
    expect(() => applyHookToProject(withPrepAndHooks, 2)).toThrow();

    // Out-of-bounds crop (x + w > 1) must be rejected
    expect(() =>
      validateProjectJson({
        ...starter,
        slides: [{ ...starter.slides[0], crop: [0.6, 0.1, 0.5, 0.5] }],
      }),
    ).toThrow();
  });
});
