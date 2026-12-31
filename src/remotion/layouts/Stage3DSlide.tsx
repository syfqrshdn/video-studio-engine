import "@react-three/fiber";
import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import type React from "react";
import { useEffect, useLayoutEffect, useState } from "react";
import {
  AbsoluteFill,
  continueRender,
  delayRender,
  interpolate,
  spring,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import * as THREE from "three";
import {
  AVATAR_ACCENT_EDGE,
  WireframeBody,
  WireframeHand,
} from "../../3d/avatars";
import { computeStage3DCameraPose } from "../../3d/cameraPresets";
import { getMotionPresetProfile } from "../../presets/motionPresets";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  TIKTOK_SAFE_BOUNDS,
} from "../../presets/safeZones";
import {
  resolveStage3DConfig,
  type MotionPreset,
  type SlideConfig,
  type Stage3DCameraPreset,
  type VariantCopy,
} from "../../schema/projectSchema";
import { colorWithOpacity, type ResolvedTheme } from "../../themes/themes";

export type Stage3DSlideProps = {
  readonly slide: SlideConfig;
  readonly copy: VariantCopy;
  readonly theme: ResolvedTheme;
  readonly motionPreset: MotionPreset;
  readonly isFirstSlide: boolean;
  readonly slideDurationInFrames: number;
  readonly imageUrl?: string;
  readonly cutoutUrl?: string;
  readonly depthMapUrl?: string;
};

const PLANE_WIDTH = 2.025;
const PLANE_HEIGHT = 3.6;
const PLANE_SEGMENTS_X = 128;
const PLANE_SEGMENTS_Y = 192;

/**
 * Loads a Three.js texture under Remotion's `delayRender` / `continueRender`
 * lifecycle so headless Chromium captures never race ahead of texture upload.
 */
function useRemotionTexture(
  url: string | undefined,
  isColorMap: boolean,
): THREE.Texture | null {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);

  useEffect(() => {
    if (!url) {
      setTexture(null);
      return;
    }

    const handle = delayRender(`Loading Stage3D texture: ${url}`);
    let settled = false;
    let disposed = false;
    let loadedTexture: THREE.Texture | null = null;

    const finish = () => {
      if (!settled) {
        settled = true;
        continueRender(handle);
      }
    };

    const loader = new THREE.TextureLoader();
    loader.setCrossOrigin("anonymous");
    loader.load(
      url,
      (tex) => {
        if (disposed) {
          tex.dispose();
          finish();
          return;
        }
        tex.colorSpace = isColorMap
          ? THREE.SRGBColorSpace
          : THREE.NoColorSpace;
        tex.minFilter = THREE.LinearMipmapLinearFilter;
        tex.magFilter = THREE.LinearFilter;
        tex.generateMipmaps = true;
        tex.needsUpdate = true;
        loadedTexture = tex;
        setTexture(tex);
        finish();
      },
      undefined,
      () => {
        // Fall back gracefully without failing the entire video render
        if (!disposed) {
          setTexture(null);
        }
        finish();
      },
    );

    return () => {
      disposed = true;
      finish();
      if (loadedTexture) {
        loadedTexture.dispose();
        loadedTexture = null;
      }
    };
  }, [url, isColorMap]);

  return texture;
}

const Stage3DCameraRig: React.FC<{
  readonly preset: Stage3DCameraPreset;
  readonly progress: number;
}> = ({ preset, progress }) => {
  const { camera, invalidate } = useThree();
  const pose = computeStage3DCameraPose(preset, progress);

  useLayoutEffect(() => {
    camera.position.set(pose.position[0], pose.position[1], pose.position[2]);
    camera.lookAt(pose.target[0], pose.target[1], pose.target[2]);
    camera.updateMatrixWorld();
    invalidate();
  }, [
    camera,
    invalidate,
    pose.position[0],
    pose.position[1],
    pose.position[2],
    pose.target[0],
    pose.target[1],
    pose.target[2],
  ]);

  return null;
};

const DepthMeshProductPlane: React.FC<{
  readonly imageUrl?: string;
  readonly cutoutUrl?: string;
  readonly depthMapUrl?: string;
  readonly depthStrength: number;
}> = ({ imageUrl, cutoutUrl, depthMapUrl, depthStrength }) => {
  const useAlphaMask = Boolean(cutoutUrl);
  const activeProductUrl = cutoutUrl ?? imageUrl;
  const productTexture = useRemotionTexture(activeProductUrl, true);
  const depthTexture = useRemotionTexture(depthMapUrl, false);

  if (!productTexture) {
    return null;
  }

  const effectiveDisplacement = depthTexture ? depthStrength : 0;
  const materialKey = `${activeProductUrl ?? "none"}-${depthMapUrl ?? "flat"}-${Boolean(productTexture)}-${Boolean(depthTexture)}`;

  return (
    <mesh position={[0, 0, 0]}>
      <planeGeometry
        args={[PLANE_WIDTH, PLANE_HEIGHT, PLANE_SEGMENTS_X, PLANE_SEGMENTS_Y]}
      />
      <meshStandardMaterial
        key={materialKey}
        map={productTexture}
        displacementMap={depthTexture ?? undefined}
        displacementScale={effectiveDisplacement}
        displacementBias={
          effectiveDisplacement > 0 ? -effectiveDisplacement * 0.45 : 0
        }
        roughness={0.88}
        metalness={0.04}
        transparent={useAlphaMask}
        alphaTest={useAlphaMask ? 0.04 : 0}
        side={THREE.FrontSide}
      />
    </mesh>
  );
};

/**
 * `stage_3d` layout:
 * 2.5D Depth-Mesh product plane (100% real product photo + Depth Anything V2
 * displacement map + optional BiRefNet cutout alpha mask) staged with optional
 * procedural Three.js wireframe avatar rigs (`wireframe_body` / `wireframe_hand`)
 * and deterministic frame-driven camera presets (strictly <= ±22° yaw/pitch).
 */
export const Stage3DSlide: React.FC<Stage3DSlideProps> = ({
  slide,
  copy,
  theme,
  motionPreset,
  isFirstSlide,
  slideDurationInFrames,
  imageUrl,
  cutoutUrl,
  depthMapUrl,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();
  const profile = getMotionPresetProfile(motionPreset);
  const stageCfg = resolveStage3DConfig(slide);

  const progress = interpolate(
    frame,
    [0, Math.max(1, slideDurationInFrames - 1)],
    [0, 1],
    { extrapolateLeft: "clamp", extrapolateRight: "clamp" },
  );

  const headerProgress = isFirstSlide
    ? 1
    : spring({
        frame,
        fps,
        config: {
          damping: profile.springDamping,
          stiffness: profile.springStiffness,
        },
      });

  const badge = copy.badge?.trim() || slide.badge?.trim() || "";
  const headline = copy.headline?.trim() || copy.h1?.trim() || slide.h1?.trim() || "";
  const subheadline =
    copy.subheadline?.trim() || copy.sub?.trim() || slide.sub?.trim() || "";
  const hasOverlayCard = Boolean(badge || headline || subheadline);
  const cardBg = colorWithOpacity(theme.surface_color, theme.card_opacity);

  // Use crisp crimson highlight (#E63946) for wireframe accents unless theme overrides accent
  const avatarAccent =
    theme.id === "dark_blueprint" && theme.accent_color === "#38BDF8"
      ? AVATAR_ACCENT_EDGE
      : theme.accent_color;

  return (
    <AbsoluteFill
      style={{
        background: `radial-gradient(circle at 50% 44%, ${theme.surface_color} 0%, ${theme.bg_color} 78%)`,
        overflow: "hidden",
      }}
    >
      {/* 2.5D Depth-Mesh + Wireframe Avatar WebGL Stage */}
      <ThreeCanvas
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        dpr={1}
        camera={{ fov: 42, near: 0.1, far: 100, position: [0, 0, 4.6] }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
          toneMapping: THREE.NoToneMapping,
        }}
        style={{
          position: "absolute",
          inset: 0,
          width: CANVAS_WIDTH,
          height: CANVAS_HEIGHT,
        }}
      >
        <Stage3DCameraRig preset={stageCfg.camera_preset} progress={progress} />

        {/* Soft neutral lighting preserving 100% real product textures & colors */}
        <ambientLight intensity={1.9} />
        <directionalLight position={[2.2, 3.0, 4.5]} intensity={0.65} />
        <directionalLight
          position={[-2.6, -1.2, 2.4]}
          intensity={0.35}
          color="#E2E8F0"
        />

        {stageCfg.avatar === "wireframe_body" ? (
          <WireframeBody
            avatarPosition={stageCfg.avatar_position}
            progress={progress}
            accentColor={avatarAccent}
          />
        ) : stageCfg.avatar === "wireframe_hand" ? (
          <WireframeHand
            avatarPosition={stageCfg.avatar_position}
            progress={progress}
            accentColor={avatarAccent}
          />
        ) : null}

        <DepthMeshProductPlane
          imageUrl={imageUrl}
          cutoutUrl={cutoutUrl}
          depthMapUrl={depthMapUrl}
          depthStrength={stageCfg.depth_strength}
        />
      </ThreeCanvas>

      {/* Subtle top/bottom vignette for typography legibility */}
      <AbsoluteFill
        style={{
          background: `linear-gradient(180deg, ${theme.vignette_color} 0%, rgba(0,0,0,0) 26%, rgba(0,0,0,0) 68%, ${theme.vignette_color} 100%)`,
          pointerEvents: "none",
        }}
      />

      {/* TikTok Shop Safe-Zone Overlay Copy (y >= 220, x <= 910, y <= 1460) */}
      {hasOverlayCard ? (
        <AbsoluteFill style={{ pointerEvents: "none" }}>
          <div
            style={{
              position: "absolute",
              left: TIKTOK_SAFE_BOUNDS.left,
              top: TIKTOK_SAFE_BOUNDS.top + 16,
              width: TIKTOK_SAFE_BOUNDS.width,
              maxHeight: TIKTOK_SAFE_BOUNDS.height - 32,
            }}
          >
            <div
              style={{
                backgroundColor: cardBg,
                border: `${theme.line_width}px solid ${theme.surface_border}`,
                borderRadius: theme.card_radius,
                padding: "22px 28px",
                backdropFilter: "blur(14px)",
                opacity: headerProgress,
                transform: `translate3d(0px, ${interpolate(headerProgress, [0, 1], [18, 0]).toFixed(2)}px, 0px)`,
              }}
            >
              {badge ? (
                <div
                  style={{
                    fontFamily: theme.font_mono,
                    fontSize: 19,
                    fontWeight: 700,
                    letterSpacing: "0.09em",
                    textTransform: "uppercase",
                    color: theme.accent_color,
                    marginBottom: 8,
                  }}
                >
                  {badge}
                </div>
              ) : null}

              {headline ? (
                <div
                  style={{
                    fontFamily: theme.font_display,
                    fontSize: 54,
                    fontWeight: 900,
                    lineHeight: 1.06,
                    letterSpacing: "-0.025em",
                    color: theme.text_primary,
                  }}
                >
                  {headline}
                </div>
              ) : null}

              {subheadline ? (
                <div
                  style={{
                    marginTop: 10,
                    fontFamily: theme.font_body,
                    fontSize: 27,
                    fontWeight: 600,
                    lineHeight: 1.3,
                    color: theme.text_secondary,
                  }}
                >
                  {subheadline}
                </div>
              ) : null}
            </div>
          </div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};
