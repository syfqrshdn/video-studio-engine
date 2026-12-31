import type React from "react";
import { Easing, interpolate, useCurrentFrame, useVideoConfig } from "remotion";
import {
  clampTiltDegrees,
  getMotionPresetProfile,
} from "../presets/motionPresets";
import type {
  MotionPreset,
  ResolvedCinemaFx,
  SlideSfx,
} from "../schema/projectSchema";

export type CinemaFXProps = {
  readonly fx: ResolvedCinemaFx;
  readonly motionPreset: MotionPreset;
  readonly sfx: SlideSfx;
  readonly isFirstSlide: boolean;
  readonly isLastSlide: boolean;
  readonly slideDurationInFrames: number;
  readonly children: React.ReactNode;
};

/**
 * Computes deterministic CinemaFX transforms strictly honoring AGENTS.md Invariant #1:
 * - 3D perspective tilt is strictly clamped to <= 4 deg (rotateX / rotateY).
 * - Rack-focus always settles cleanly to 0px blur so product textures stay crisp.
 */
export const CinemaFX: React.FC<CinemaFXProps> = ({
  fx,
  motionPreset,
  sfx,
  isFirstSlide,
  isLastSlide,
  slideDurationInFrames,
  children,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const profile = getMotionPresetProfile(motionPreset);
  const progress = interpolate(
    frame,
    [0, Math.max(1, slideDurationInFrames - 1)],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  // Subtle optical zoom drift (always smooth, never distorts product)
  const baseScale = 1 + progress * profile.cameraScaleDrift;

  // Bounded 3D tilt (strictly <= 4 deg per AGENTS.md Invariant #1)
  const maxTilt = fx.tilt_3d ? Math.min(profile.maxTiltDeg || 2.4, 4) : 0;
  const rotateY = fx.tilt_3d
    ? clampTiltDegrees(interpolate(progress, [0, 1], [-maxTilt, maxTilt]))
    : 0;
  const rotateX = fx.tilt_3d
    ? clampTiltDegrees(interpolate(progress, [0, 0.5, 1], [maxTilt * 0.45, 0, -maxTilt * 0.35]))
    : 0;

  // Damped spring micro-shake synced to enter/accent impact SFX
  let shakeX = 0;
  let shakeY = 0;
  if (fx.micro_shake && profile.shakeAmplitudePx > 0) {
    const enterImpact =
      sfx.enter === "sub_hit" || sfx.enter === "metallic_snap";
    if (enterImpact && frame < Math.round(fps * 0.28)) {
      const tSec = frame / fps;
      const decay = Math.exp(-tSec * 22);
      shakeX += Math.sin(tSec * 92) * profile.shakeAmplitudePx * decay;
      shakeY += Math.cos(tSec * 78) * profile.shakeAmplitudePx * 0.65 * decay;
    }
    const accentFrame = Math.round(slideDurationInFrames * 0.38);
    const accentImpact =
      sfx.accent === "sub_hit" || sfx.accent === "metallic_snap";
    if (accentImpact && frame >= accentFrame && frame < accentFrame + Math.round(fps * 0.24)) {
      const tSec = (frame - accentFrame) / fps;
      const decay = Math.exp(-tSec * 24);
      shakeX += Math.sin(tSec * 88) * profile.shakeAmplitudePx * 0.7 * decay;
      shakeY += Math.cos(tSec * 72) * profile.shakeAmplitudePx * 0.5 * decay;
    }
  }

  // Whip-cut directional slide transition (skip entry whip on frame 0 hook)
  let whipX = 0;
  let whipScaleBoost = 0;
  if (fx.whip_cut && profile.whipDurationFrames > 0) {
    const whipFrames = profile.whipDurationFrames;
    if (!isFirstSlide && frame < whipFrames) {
      const p = interpolate(frame, [0, whipFrames], [1, 0], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
        easing: Easing.out(Easing.cubic),
      });
      whipX += p * 110;
      whipScaleBoost += p * 0.035;
    }
    if (!isLastSlide && frame > slideDurationInFrames - whipFrames) {
      const p = interpolate(
        frame,
        [slideDurationInFrames - whipFrames, slideDurationInFrames],
        [0, 1],
        {
          extrapolateLeft: "clamp",
          extrapolateRight: "clamp",
          easing: Easing.in(Easing.cubic),
        },
      );
      whipX -= p * 95;
      whipScaleBoost += p * 0.03;
    }
  }

  // Rack-focus settles cleanly to 0px blur within 0.24s (never blurs Frame 0 on slide 1)
  let blurPx = 0;
  if (fx.rack_focus && !isFirstSlide && profile.rackFocusMaxBlurPx > 0) {
    const settleFrames = Math.max(4, Math.round(fps * 0.22));
    blurPx = interpolate(frame, [0, settleFrames], [profile.rackFocusMaxBlurPx, 0], {
      extrapolateLeft: "clamp",
      extrapolateRight: "clamp",
      easing: Easing.out(Easing.cubic),
    });
  }

  const totalScale = baseScale + whipScaleBoost;

  return (
    <div
      style={{
        position: "absolute",
        inset: 0,
        perspective: 1400,
        overflow: "hidden",
      }}
    >
      <div
        style={{
          position: "absolute",
          inset: 0,
          transformOrigin: "50% 50%",
          transform: `translate3d(${(shakeX + whipX).toFixed(2)}px, ${shakeY.toFixed(2)}px, 0px) scale(${totalScale.toFixed(4)}) rotateX(${rotateX.toFixed(3)}deg) rotateY(${rotateY.toFixed(3)}deg)`,
          filter: blurPx > 0.08 ? `blur(${blurPx.toFixed(2)}px)` : undefined,
          willChange: "transform",
        }}
      >
        {children}
      </div>
    </div>
  );
};
