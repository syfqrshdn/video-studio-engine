import "@react-three/fiber";
import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import type React from "react";
import { useCallback, useEffect, useLayoutEffect, useMemo, useState } from "react";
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
  SchematicPropsRenderer,
  WireframeBody,
  WireframeHand,
  resolveAvatarTransform,
  type AvatarTransform,
} from "../../3d/avatars";
import { computeStage3DCameraPose } from "../../3d/cameraPresets";
import {
  COMMERCIAL_STUDIO_BACKDROP_GRADIENT,
  GlbProductModel,
  computeStudioSpecularSweep,
} from "../../3d/GlbProductModel";
import {
  HIGHLIGHT_ALIGNED_COLOR,
  HIGHLIGHT_STRAIN_COLOR,
  computeRigAnchorWorldPositions,
  interpolateRigKeyframes,
  resolveHighlightZoneMap,
} from "../../3d/rigKinematics";
import { getMotionPresetProfile } from "../../presets/motionPresets";
import {
  CANVAS_HEIGHT,
  CANVAS_WIDTH,
  TIKTOK_SAFE_BOUNDS,
} from "../../presets/safeZones";
import {
  resolveStage3DConfig,
  type HighlightTone,
  type HighlightZoneItem,
  type MotionPreset,
  type RigAnchor,
  type RigKeyframe,
  type SlideConfig,
  type Stage3DAvatar,
  type Stage3DAvatarPosition,
  type Stage3DCameraPreset,
  type Stage3DProp,
  type Stage3DSplitSide,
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
  readonly modelUrl?: string;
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
  readonly distanceScale?: number;
}> = ({ preset, progress, distanceScale = 1 }) => {
  const { camera, invalidate } = useThree();
  const pose = computeStage3DCameraPose(preset, progress);

  const px = pose.position[0] * distanceScale;
  const py = pose.position[1] * distanceScale;
  const pz = pose.position[2] * distanceScale;

  useLayoutEffect(() => {
    camera.position.set(px, py, pz);
    camera.lookAt(pose.target[0], pose.target[1], pose.target[2]);
    camera.updateMatrixWorld();
    invalidate();
  }, [
    camera,
    invalidate,
    px,
    py,
    pz,
    pose.target[0],
    pose.target[1],
    pose.target[2],
  ]);

  return null;
};

const GlbToneMappingRig: React.FC<{
  readonly enabled: boolean;
}> = ({ enabled }) => {
  const { gl, invalidate } = useThree();

  useLayoutEffect(() => {
    gl.toneMapping = enabled
      ? THREE.ACESFilmicToneMapping
      : THREE.NoToneMapping;
    gl.toneMappingExposure = enabled ? 1.12 : 1.0;
    invalidate();
  }, [gl, enabled, invalidate]);

  return null;
};

/**
 * Deterministic radial-gradient contact shadow + subtle dark-slate studio floor sheen
 * rendered underneath the hero product so matte black objects never float in a void.
 */
function createRadialFalloffTexture(
  r: number,
  g: number,
  b: number,
  peakAlpha: number,
  exponent: number,
): THREE.DataTexture {
  const size = 128;
  const data = new Uint8Array(size * size * 4);
  const half = (size - 1) / 2;

  for (let y = 0; y < size; y += 1) {
    for (let x = 0; x < size; x += 1) {
      const dx = (x - half) / half;
      const dy = (y - half) / half;
      const dist = Math.min(1, Math.hypot(dx, dy));
      const falloff = Math.pow(1 - dist, exponent);
      const alpha = Math.max(0, Math.min(255, Math.round(falloff * peakAlpha * 255)));
      const idx = (y * size + x) * 4;
      data[idx] = r;
      data[idx + 1] = g;
      data[idx + 2] = b;
      data[idx + 3] = alpha;
    }
  }

  const tex = new THREE.DataTexture(data, size, size, THREE.RGBAFormat);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}

const ContactShadowFloor: React.FC<{
  readonly y?: number;
  readonly radius?: number;
}> = ({ y = -1.08, radius = 2.65 }) => {
  const textures = useMemo(() => {
    const floorSheen = createRadialFalloffTexture(34, 44, 58, 0.42, 1.8);
    const contactShadow = createRadialFalloffTexture(2, 4, 8, 0.72, 2.35);
    return { floorSheen, contactShadow };
  }, []);

  useEffect(() => {
    return () => {
      textures.floorSheen.dispose();
      textures.contactShadow.dispose();
    };
  }, [textures]);

  return (
    <group position={[0, y, 0]}>
      {/* Subtle dark-slate studio floor sweep */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.008, 0]}>
        <planeGeometry args={[radius * 2.1, radius * 2.1]} />
        <meshBasicMaterial
          map={textures.floorSheen}
          transparent
          depthWrite={false}
        />
      </mesh>
      {/* Grounded soft contact shadow directly under product mass */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]}>
        <planeGeometry args={[radius * 1.12, radius * 1.12]} />
        <meshBasicMaterial
          map={textures.contactShadow}
          transparent
          depthWrite={false}
        />
      </mesh>
    </group>
  );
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

const RigWithPropsAssembly: React.FC<{
  readonly avatar: Stage3DAvatar;
  readonly avatarPosition: Stage3DAvatarPosition;
  readonly rigKeyframes?: readonly RigKeyframe[];
  readonly highlightZones?: readonly HighlightZoneItem[];
  readonly defaultHighlightTone: HighlightTone;
  readonly propsList?: readonly Stage3DProp[];
  readonly accentColor: string;
  readonly frame: number;
  readonly totalFrames: number;
  readonly fps: number;
  readonly transformOverride?: AvatarTransform;
}> = ({
  avatar,
  avatarPosition,
  rigKeyframes,
  highlightZones,
  defaultHighlightTone,
  propsList,
  accentColor,
  frame,
  totalFrames,
  fps,
  transformOverride,
}) => {
  const denom = Math.max(1, totalFrames - 1);
  const progress = Math.max(0, Math.min(1, frame / denom));

  const rootTransform = useMemo(
    () =>
      transformOverride ??
      resolveAvatarTransform(avatar, avatarPosition, progress),
    [transformOverride, avatar, avatarPosition, progress],
  );

  const pose = useMemo(
    () => interpolateRigKeyframes(rigKeyframes, progress),
    [rigKeyframes, progress],
  );

  const highlightMap = useMemo(
    () =>
      resolveHighlightZoneMap(highlightZones, defaultHighlightTone, accentColor),
    [highlightZones, defaultHighlightTone, accentColor],
  );

  const anchors = useMemo(
    () => computeRigAnchorWorldPositions(pose, rootTransform),
    [pose, rootTransform],
  );

  const sampleAnchorAtFrame = useCallback(
    (anchor: RigAnchor, sampleFrame: number) => {
      const sampleProgress = Math.max(0, Math.min(1, sampleFrame / denom));
      const sampleTransform =
        transformOverride ??
        resolveAvatarTransform(avatar, avatarPosition, sampleProgress);
      const samplePose = interpolateRigKeyframes(rigKeyframes, sampleProgress);
      const sampleAnchors = computeRigAnchorWorldPositions(
        samplePose,
        sampleTransform,
      );
      return sampleAnchors[anchor];
    },
    [denom, transformOverride, avatar, avatarPosition, rigKeyframes],
  );

  return (
    <group>
      {avatar === "wireframe_body" ? (
        <WireframeBody
          avatarPosition={avatarPosition}
          progress={progress}
          accentColor={accentColor}
          pose={pose}
          highlightMap={highlightMap}
          transformOverride={rootTransform}
        />
      ) : avatar === "wireframe_hand" ? (
        <WireframeHand
          avatarPosition={avatarPosition}
          progress={progress}
          accentColor={accentColor}
          pose={pose}
          highlightMap={highlightMap}
          transformOverride={rootTransform}
        />
      ) : null}

      {propsList && propsList.length > 0 ? (
        <SchematicPropsRenderer
          props={propsList}
          anchors={anchors}
          currentFrame={frame}
          fps={fps}
          sampleAnchorAtFrame={sampleAnchorAtFrame}
          accentColor={accentColor}
        />
      ) : null}
    </group>
  );
};

function resolveSideAccentColor(
  side: Stage3DSplitSide,
  fallbackTone: HighlightTone,
  themeAccent: string,
): string {
  if (side.accent_color) return side.accent_color;
  const tone = side.tone ?? fallbackTone;
  if (tone === "aligned" || tone === "locked") return HIGHLIGHT_ALIGNED_COLOR;
  if (tone === "accent") return themeAccent;
  return HIGHLIGHT_STRAIN_COLOR;
}

/**
 * `stage_3d` layout:
 * - Single-rig mode: 2.5D depth-displaced product plane (100% real product photo +
 *   Depth Anything V2 displacement map + optional BiRefNet cutout alpha mask)
 *   combined with an optional data-driven 12-joint articulated wireframe rig
 *   (`rig_keyframes`, `highlight_zones`, schematic `props` including damped-pendulum
 *   `dangling_strap`).
 * - `split_comparison` mode: two side-by-side articulated wireframe rigs inside
 *   one 9:16 frame (e.g. Left = Strain / Without vs Right = Aligned / With)
 *   with safe-zone top & bottom comparison labels.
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
  modelUrl,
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

  const avatarAccent =
    theme.id === "dark_blueprint" && theme.accent_color === "#38BDF8"
      ? AVATAR_ACCENT_EDGE
      : theme.accent_color;

  const splitCfg = slide.split_comparison?.enabled ? slide.split_comparison : null;

  const splitLeftAccent = splitCfg
    ? resolveSideAccentColor(splitCfg.left, "strain", theme.accent_color)
    : HIGHLIGHT_STRAIN_COLOR;
  const splitRightAccent = splitCfg
    ? resolveSideAccentColor(splitCfg.right, "aligned", theme.accent_color)
    : HIGHLIGHT_ALIGNED_COLOR;

  const splitLeftTransform = useMemo<AvatarTransform>(
    () => ({
      position: [-0.82, -0.18, -0.25],
      rotation: [0, 0.16, 0],
      scale: 0.68,
    }),
    [],
  );

  const splitRightTransform = useMemo<AvatarTransform>(
    () => ({
      position: [0.82, -0.18, -0.25],
      rotation: [0, -0.16, 0],
      scale: 0.68,
    }),
    [],
  );

  const hasGlbModel = !splitCfg && Boolean(modelUrl);
  const hasProductPlane = !splitCfg && !hasGlbModel && Boolean(cutoutUrl ?? imageUrl);
  const useCommercialStudioBackdrop = hasGlbModel || theme.id !== "clean_light";
  const specularSweep = useMemo(
    () => computeStudioSpecularSweep(progress),
    [progress],
  );

  return (
    <AbsoluteFill
      style={{
        background: useCommercialStudioBackdrop
          ? COMMERCIAL_STUDIO_BACKDROP_GRADIENT
          : `radial-gradient(circle at 50% 44%, ${theme.surface_color} 0%, ${theme.bg_color} 78%)`,
        overflow: "hidden",
      }}
    >
      {/* 2.5D Depth-Mesh / Universal .glb Product Model + Wireframe Rig WebGL Stage */}
      <ThreeCanvas
        width={CANVAS_WIDTH}
        height={CANVAS_HEIGHT}
        dpr={1}
        camera={{ fov: 42, near: 0.1, far: 100, position: [0, 0, 4.6] }}
        gl={{
          antialias: true,
          alpha: true,
          powerPreference: "high-performance",
          toneMapping: hasGlbModel
            ? THREE.ACESFilmicToneMapping
            : THREE.NoToneMapping,
        }}
        style={{
          position: "absolute",
          inset: 0,
          width: CANVAS_WIDTH,
          height: CANVAS_HEIGHT,
        }}
      >
        <GlbToneMappingRig enabled={hasGlbModel} />
        <Stage3DCameraRig
          preset={stageCfg.camera_preset}
          progress={progress}
          distanceScale={splitCfg ? 1.18 : 1}
        />

        {hasGlbModel ? (
          <>
            {/* Commercial studio 3-point lighting + crisp matte-separation rim + deterministic specular sweep */}
            <ambientLight intensity={0.5} />
            <directionalLight
              position={[3.2, 4.4, 4.5]}
              intensity={2.35}
              color="#FFFDF8"
            />
            <directionalLight
              position={[-3.6, 1.8, 3.0]}
              intensity={1.25}
              color="#DCE8F8"
            />
            {/* Crisp rear rim light separating matte black edges from dark-slate backdrop */}
            <directionalLight
              position={[0.2, 3.2, -4.6]}
              intensity={2.4}
              color="#E2EEFF"
            />
            {/* Deterministic frame-driven studio specular light sweep */}
            <directionalLight
              position={specularSweep.position}
              intensity={specularSweep.intensity}
              color="#FFFFFF"
            />
          </>
        ) : (
          <>
            {/* Soft neutral lighting preserving 100% real product textures & colors */}
            <ambientLight intensity={1.9} />
            <directionalLight position={[2.2, 3.0, 4.5]} intensity={0.65} />
            <directionalLight
              position={[-2.6, -1.2, 2.4]}
              intensity={0.35}
              color="#E2E8F0"
            />
          </>
        )}

        {splitCfg ? (
          <group>
            <RigWithPropsAssembly
              avatar={splitCfg.left.avatar}
              avatarPosition="left"
              rigKeyframes={splitCfg.left.rig_keyframes}
              highlightZones={splitCfg.left.highlight_zones}
              defaultHighlightTone={splitCfg.left.tone ?? "strain"}
              propsList={splitCfg.left.props}
              accentColor={splitLeftAccent}
              frame={frame}
              totalFrames={slideDurationInFrames}
              fps={fps}
              transformOverride={splitLeftTransform}
            />
            <RigWithPropsAssembly
              avatar={splitCfg.right.avatar}
              avatarPosition="right"
              rigKeyframes={splitCfg.right.rig_keyframes}
              highlightZones={splitCfg.right.highlight_zones}
              defaultHighlightTone={splitCfg.right.tone ?? "aligned"}
              propsList={splitCfg.right.props}
              accentColor={splitRightAccent}
              frame={frame}
              totalFrames={slideDurationInFrames}
              fps={fps}
              transformOverride={splitRightTransform}
            />
          </group>
        ) : (
          <group>
            {stageCfg.avatar !== "none" ||
            (slide.props && slide.props.length > 0) ? (
              <RigWithPropsAssembly
                avatar={stageCfg.avatar}
                avatarPosition={stageCfg.avatar_position}
                rigKeyframes={slide.rig_keyframes}
                highlightZones={slide.highlight_zones}
                defaultHighlightTone="target"
                propsList={slide.props}
                accentColor={avatarAccent}
                frame={frame}
                totalFrames={slideDurationInFrames}
                fps={fps}
              />
            ) : null}

            {hasGlbModel || hasProductPlane ? (
              <ContactShadowFloor y={hasGlbModel ? -1.08 : -1.72} />
            ) : null}

            {hasGlbModel && modelUrl ? (
              <GlbProductModel
                url={modelUrl}
                progress={progress}
                config={slide.model_config}
              />
            ) : hasProductPlane ? (
              <DepthMeshProductPlane
                imageUrl={imageUrl}
                cutoutUrl={cutoutUrl}
                depthMapUrl={depthMapUrl}
                depthStrength={stageCfg.depth_strength}
              />
            ) : null}
          </group>
        )}
      </ThreeCanvas>

      {/* Center vertical split divider when split_comparison is active */}
      {splitCfg ? (
        <div
          style={{
            position: "absolute",
            left: CANVAS_WIDTH / 2 - 1,
            top: TIKTOK_SAFE_BOUNDS.top + 160,
            bottom: CANVAS_HEIGHT - TIKTOK_SAFE_BOUNDS.bottom + 80,
            width: 2,
            background: `linear-gradient(180deg, transparent 0%, ${splitCfg.divider_color ?? "rgba(148, 163, 184, 0.42)"} 20%, ${splitCfg.divider_color ?? "rgba(148, 163, 184, 0.42)"} 80%, transparent 100%)`,
            pointerEvents: "none",
          }}
        />
      ) : null}

      {/* Subtle top/bottom vignette for typography legibility */}
      <AbsoluteFill
        style={{
          background: `linear-gradient(180deg, ${theme.vignette_color} 0%, rgba(0,0,0,0) 26%, rgba(0,0,0,0) 68%, ${theme.vignette_color} 100%)`,
          pointerEvents: "none",
        }}
      />

      {/* TikTok Shop Safe-Zone Overlay Copy & Optional Split Comparison Labels */}
      <AbsoluteFill style={{ pointerEvents: "none" }}>
        <div
          style={{
            position: "absolute",
            left: TIKTOK_SAFE_BOUNDS.left,
            top: TIKTOK_SAFE_BOUNDS.top + 16,
            width: TIKTOK_SAFE_BOUNDS.width,
            height: TIKTOK_SAFE_BOUNDS.height - 32,
            display: "flex",
            flexDirection: "column",
            justifyContent: "space-between",
          }}
        >
          {/* Top Safe-Zone Headline & Optional Split Top Labels */}
          <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
            {hasOverlayCard ? (
              <div
                style={{
                  backgroundColor: cardBg,
                  border: `${theme.line_width}px solid ${theme.surface_border}`,
                  borderRadius: theme.card_radius,
                  padding: "20px 26px",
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
                      fontSize: 52,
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
                      fontSize: 26,
                      fontWeight: 600,
                      lineHeight: 1.3,
                      color: theme.text_secondary,
                    }}
                  >
                    {subheadline}
                  </div>
                ) : null}
              </div>
            ) : null}

            {splitCfg && (splitCfg.left.label || splitCfg.right.label) ? (
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 14,
                  opacity: headerProgress,
                }}
              >
                <div
                  style={{
                    backgroundColor: cardBg,
                    border: `2px solid ${splitLeftAccent}`,
                    borderRadius: theme.card_radius,
                    padding: "12px 16px",
                    backdropFilter: "blur(12px)",
                  }}
                >
                  <div
                    style={{
                      fontFamily: theme.font_mono,
                      fontSize: 21,
                      fontWeight: 800,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      color: splitLeftAccent,
                    }}
                  >
                    {splitCfg.left.label ?? "WITHOUT"}
                  </div>
                  {splitCfg.left.sublabel ? (
                    <div
                      style={{
                        marginTop: 4,
                        fontFamily: theme.font_body,
                        fontSize: 20,
                        fontWeight: 600,
                        color: theme.text_secondary,
                      }}
                    >
                      {splitCfg.left.sublabel}
                    </div>
                  ) : null}
                </div>

                <div
                  style={{
                    backgroundColor: cardBg,
                    border: `2px solid ${splitRightAccent}`,
                    borderRadius: theme.card_radius,
                    padding: "12px 16px",
                    backdropFilter: "blur(12px)",
                  }}
                >
                  <div
                    style={{
                      fontFamily: theme.font_mono,
                      fontSize: 21,
                      fontWeight: 800,
                      letterSpacing: "0.06em",
                      textTransform: "uppercase",
                      color: splitRightAccent,
                    }}
                  >
                    {splitCfg.right.label ?? "WITH"}
                  </div>
                  {splitCfg.right.sublabel ? (
                    <div
                      style={{
                        marginTop: 4,
                        fontFamily: theme.font_body,
                        fontSize: 20,
                        fontWeight: 600,
                        color: theme.text_secondary,
                      }}
                    >
                      {splitCfg.right.sublabel}
                    </div>
                  ) : null}
                </div>
              </div>
            ) : null}
          </div>

          {/* Optional Bottom Safe-Zone Split Comparison Labels (strictly y <= 1460) */}
          {splitCfg &&
          (splitCfg.left.bottom_label || splitCfg.right.bottom_label) ? (
            <div
              style={{
                display: "grid",
                gridTemplateColumns: "1fr 1fr",
                gap: 14,
                opacity: headerProgress,
              }}
            >
              <div
                style={{
                  backgroundColor: cardBg,
                  border: `1.5px solid ${splitLeftAccent}`,
                  borderRadius: theme.card_radius,
                  padding: "12px 16px",
                  backdropFilter: "blur(12px)",
                  fontFamily: theme.font_body,
                  fontSize: 22,
                  fontWeight: 700,
                  color: theme.text_primary,
                  textAlign: "center",
                }}
              >
                {splitCfg.left.bottom_label ?? ""}
              </div>
              <div
                style={{
                  backgroundColor: cardBg,
                  border: `1.5px solid ${splitRightAccent}`,
                  borderRadius: theme.card_radius,
                  padding: "12px 16px",
                  backdropFilter: "blur(12px)",
                  fontFamily: theme.font_body,
                  fontSize: 22,
                  fontWeight: 700,
                  color: theme.text_primary,
                  textAlign: "center",
                }}
              >
                {splitCfg.right.bottom_label ?? ""}
              </div>
            </div>
          ) : null}
        </div>
      </AbsoluteFill>
    </AbsoluteFill>
  );
};
