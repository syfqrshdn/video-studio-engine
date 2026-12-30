import "@react-three/fiber";
import type React from "react";
import { Suspense, useEffect, useLayoutEffect, useMemo, useState } from "react";
import { ContactShadows, Line, useGLTF } from "@react-three/drei";
import { useThree } from "@react-three/fiber";
import { ThreeCanvas } from "@remotion/three";
import {
  AbsoluteFill,
  Easing,
  continueRender,
  delayRender,
  getStaticFiles,
  interpolate,
  staticFile,
  useCurrentFrame,
  useVideoConfig,
} from "remotion";
import * as THREE from "three";
import { hasPublicAsset } from "./MediaStage";

export type CameraMotionPreset = "orbit" | "push-in" | "parallax" | "turntable";

export type Product3DStageProps = {
  /**
   * Optional product slug (e.g. "atlas-lever-belt").
   * When provided and modelPath is omitted, automatically checks
   * public/projects/<slug>/models/*.glb (or *.gltf) for a real 3D scan.
   */
  readonly projectSlug?: string;
  /**
   * Explicit relative path inside public/ to a real 3D model (.glb / .gltf),
   * e.g. "projects/atlas-lever-belt/models/belt-10mm.glb".
   */
  readonly modelPath?: string;
  /**
   * Relative path inside public/ to the real transparent product .png cutout
   * used in 2.5D mode when no .glb model exists or when forceCutoutFallback=true.
   */
  readonly cutoutPath?: string;
  /**
   * Set true if the operator rejects a generated .glb mesh during audit-sheet
   * review to immediately force the 1-to-1 2.5D real .png cutout fallback.
   */
  readonly forceCutoutFallback?: boolean;
  /** Label shown only if neither a .glb model nor a .png cutout is present yet. */
  readonly slotLabel?: string;
  /** Studio backdrop color (default: deep dark navy/charcoal). */
  readonly backgroundColor?: string;
  /** Configurable product accent color for rim light, CAD rings, and leader lines. */
  readonly accentColor?: string;
  /** Secondary subtle studio highlight color. */
  readonly secondaryAccentColor?: string;
  /** Deterministic frame-driven camera behavior. */
  readonly cameraMotion?: CameraMotionPreset;
  /** Whether to render animated 3D callout rings & leader lines around the product. */
  readonly showCalloutAccents?: boolean;
  /** Uniform target size in Three.js world units for auto-scaled .glb or .png. */
  readonly targetSize?: number;
  /** Optional explicit width/height override (defaults to composition width/height). */
  readonly width?: number;
  readonly height?: number;
};

const normalizePublicPath = (p: string): string => p.replace(/^\/+/, "");
const isRemoteUrl = (p: string): boolean => /^https?:\/\//i.test(p);

const toAssetUrl = (assetPath: string): string =>
  isRemoteUrl(assetPath) ? assetPath : staticFile(normalizePublicPath(assetPath));

/**
 * Resolves a real .glb/.gltf model either from an explicit modelPath or by
 * auto-discovering the first .glb/.gltf under public/projects/<slug>/models/.
 */
export const resolveProductModelPath = (
  projectSlug?: string,
  modelPath?: string,
): string | null => {
  if (modelPath && hasPublicAsset(modelPath)) {
    return modelPath;
  }
  if (!projectSlug) {
    return null;
  }
  const files = getStaticFiles();
  if (!Array.isArray(files) || files.length === 0) {
    return null;
  }
  const prefix = `projects/${projectSlug}/models/`;
  const match = files
    .map((f) => normalizePublicPath(f.name))
    .filter((name) => name.startsWith(prefix) && /\.(glb|gltf)$/i.test(name))
    .sort((a, b) => a.localeCompare(b))[0];

  return match ?? null;
};

/**
 * Strictly frame-driven deterministic camera controller.
 * NEVER uses useFrame() clock time so 60fps headless renders are 100% deterministic.
 */
const DeterministicCameraRig: React.FC<{
  readonly motion: CameraMotionPreset;
  readonly is25D: boolean;
}> = ({ motion, is25D }) => {
  const { camera } = useThree();
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const endFrame = Math.max(1, durationInFrames - 1);

  const t = interpolate(frame, [0, endFrame], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.25, 0.1, 0.25, 1),
  });

  useLayoutEffect(() => {
    let azimuth = 0;
    let radius = 5.8;
    let camY = 1.05;

    if (motion === "push-in") {
      azimuth = interpolate(t, [0, 1], [-0.14, 0.14]);
      radius = interpolate(t, [0, 1], [6.4, 4.85]);
      camY = interpolate(t, [0, 1], [1.35, 0.85]);
    } else if (motion === "parallax") {
      azimuth = interpolate(t, [0, 1], [-0.24, 0.24]);
      radius = interpolate(t, [0, 1], [5.85, 5.1]);
      camY = interpolate(t, [0, 1], [1.15, 0.88]);
    } else if (motion === "turntable") {
      azimuth = 0;
      radius = interpolate(t, [0, 1], [5.7, 5.2]);
      camY = 1.0;
    } else {
      // "orbit": wider sweep for full 3D .glb, safe front-facing parallax sweep for 2.5D .png
      const maxAngle = is25D ? 0.26 : 0.62;
      azimuth = interpolate(t, [0, 1], [-maxAngle, maxAngle]);
      radius = interpolate(t, [0, 1], [6.1, 5.0]);
      camY = interpolate(t, [0, 1], [1.28, 0.85]);
    }

    const camX = Math.sin(azimuth) * radius;
    const camZ = Math.cos(azimuth) * radius;

    camera.position.set(camX, camY, camZ);
    camera.lookAt(0, 0.08, 0);
    camera.updateProjectionMatrix();
  }, [camera, motion, is25D, t]);

  return null;
};

/**
 * Mode 1 (1-to-1 Real 3D Model): Loads an authentic .glb/.gltf scan via useGLTF,
 * auto-centers and auto-scales uniformly, and preserves original PBR materials 1-to-1.
 */
const GlbProductModel: React.FC<{
  readonly src: string;
  readonly targetSize: number;
  readonly motion: CameraMotionPreset;
}> = ({ src, targetSize, motion }) => {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();
  const gltf = useGLTF(src);

  const normalizedScene = useMemo(() => {
    const clone = gltf.scene.clone(true);
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });

    const box = new THREE.Box3().setFromObject(clone);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const maxDim = Math.max(size.x, size.y, size.z, 0.001);
    const uniformScale = targetSize / maxDim;

    clone.scale.setScalar(uniformScale);
    clone.position.set(
      -center.x * uniformScale,
      -center.y * uniformScale,
      -center.z * uniformScale,
    );
    return clone;
  }, [gltf.scene, targetSize]);

  const endFrame = Math.max(1, durationInFrames - 1);
  const rotationY =
    motion === "turntable"
      ? interpolate(frame, [0, endFrame], [0, Math.PI * 2])
      : interpolate(frame, [0, endFrame], [-0.28, 0.32]);
  const floatY = Math.sin((frame / fps) * Math.PI * 1.1) * 0.06 + 0.12;

  return (
    <group position={[0, floatY, 0]} rotation={[0, rotationY, 0]}>
      <primitive object={normalizedScene} />
    </group>
  );
};

/**
 * Mode 2 (1-to-1 2.5D Real Cutout Fallback): Mounts the real transparent .png product
 * cutout as a high-res aspect-locked plane inside the 3D scene with delayRender sync.
 */
const CutoutProductPlane: React.FC<{
  readonly src: string;
  readonly targetSize: number;
  readonly motion: CameraMotionPreset;
  readonly accentColor: string;
}> = ({ src, targetSize, motion, accentColor }) => {
  const frame = useCurrentFrame();
  const { durationInFrames, fps } = useVideoConfig();

  const [renderHandle] = useState(() =>
    delayRender(`Loading 2.5D product cutout texture: ${src}`),
  );
  const [loaded, setLoaded] = useState<{
    readonly texture: THREE.Texture;
    readonly width: number;
    readonly height: number;
  } | null>(null);

  useEffect(() => {
    let active = true;
    const loader = new THREE.TextureLoader();

    loader.load(
      src,
      (texture) => {
        if (!active) {
          texture.dispose();
          return;
        }
        texture.colorSpace = THREE.SRGBColorSpace;
        texture.minFilter = THREE.LinearMipmapLinearFilter;
        texture.magFilter = THREE.LinearFilter;
        texture.generateMipmaps = true;
        texture.needsUpdate = true;

        const img = texture.image as { width?: number; height?: number } | undefined;
        const imgW = img?.width && img.width > 0 ? img.width : 1000;
        const imgH = img?.height && img.height > 0 ? img.height : 1000;
        const aspect = imgW / imgH;

        let planeW = targetSize;
        let planeH = targetSize;
        if (aspect >= 1) {
          planeW = targetSize * 1.15;
          planeH = planeW / aspect;
        } else {
          planeH = targetSize * 1.05;
          planeW = planeH * aspect;
        }

        setLoaded({ texture, width: planeW, height: planeH });
        continueRender(renderHandle);
      },
      undefined,
      () => {
        if (active) {
          continueRender(renderHandle);
        }
      },
    );

    return () => {
      active = false;
    };
  }, [src, targetSize, renderHandle]);

  useEffect(() => {
    return () => {
      loaded?.texture.dispose();
    };
  }, [loaded]);

  const endFrame = Math.max(1, durationInFrames - 1);
  const swayY =
    motion === "turntable"
      ? interpolate(frame, [0, endFrame], [-0.18, 0.18])
      : interpolate(frame, [0, endFrame], [-0.1, 0.1]);
  const floatY = Math.sin((frame / fps) * Math.PI * 1.05) * 0.065 + 0.15;

  if (!loaded) {
    return null;
  }

  return (
    <group position={[0, floatY, 0]} rotation={[0, swayY, 0]}>
      {/* Soft luminous studio halo behind dark product cutouts for crisp edge separation */}
      <mesh position={[0, 0, -0.18]}>
        <circleGeometry args={[Math.max(loaded.width, loaded.height) * 0.62, 48]} />
        <meshBasicMaterial
          color={accentColor}
          transparent
          opacity={0.14}
          depthWrite={false}
        />
      </mesh>
      <mesh position={[0, 0, -0.12]}>
        <circleGeometry args={[Math.max(loaded.width, loaded.height) * 0.44, 48]} />
        <meshBasicMaterial
          color="#FFFFFF"
          transparent
          opacity={0.16}
          depthWrite={false}
        />
      </mesh>

      {/* Authentic 1-to-1 product cutout plane (toneMapped=false preserves true photo color) */}
      <mesh castShadow>
        <planeGeometry args={[loaded.width, loaded.height]} />
        <meshBasicMaterial
          map={loaded.texture}
          transparent
          alphaTest={0.02}
          side={THREE.DoubleSide}
          toneMapped={false}
        />
      </mesh>
    </group>
  );
};

/**
 * Procedural 3D studio environment ONLY:
 * CAD perspective floor grid, stage base rings, and animated 3D callout leader lines.
 * NEVER fabricates a product out of primitive shapes.
 */
const StudioStageAccents: React.FC<{
  readonly accentColor: string;
  readonly secondaryAccentColor: string;
  readonly showCalloutAccents: boolean;
}> = ({ accentColor, secondaryAccentColor, showCalloutAccents }) => {
  const frame = useCurrentFrame();
  const { durationInFrames } = useVideoConfig();
  const endFrame = Math.max(1, durationInFrames - 1);

  const outerRingRot = interpolate(frame, [0, endFrame], [0, Math.PI * 0.65]);
  const innerRingRot = interpolate(frame, [0, endFrame], [0, -Math.PI * 0.9]);
  const leaderReveal = interpolate(frame, [10, 42], [0, 1], {
    extrapolateLeft: "clamp",
    extrapolateRight: "clamp",
    easing: Easing.bezier(0.22, 1, 0.36, 1),
  });

  const leftLeaderPoints: ReadonlyArray<[number, number, number]> = useMemo(() => {
    const p0: [number, number, number] = [-1.05, 0.35, 0.1];
    const p1: [number, number, number] = [
      interpolate(leaderReveal, [0, 0.5], [-1.05, -1.55], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      }),
      interpolate(leaderReveal, [0, 0.5], [0.35, 0.85], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      }),
      0.1,
    ];
    const p2: [number, number, number] = [
      interpolate(leaderReveal, [0.5, 1], [-1.55, -2.05], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      }),
      0.85,
      0.1,
    ];
    return leaderReveal > 0.5 ? [p0, p1, p2] : [p0, p1];
  }, [leaderReveal]);

  const rightLeaderPoints: ReadonlyArray<[number, number, number]> = useMemo(() => {
    const p0: [number, number, number] = [1.05, -0.25, 0.1];
    const p1: [number, number, number] = [
      interpolate(leaderReveal, [0, 0.5], [1.05, 1.55], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      }),
      interpolate(leaderReveal, [0, 0.5], [-0.25, -0.72], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      }),
      0.1,
    ];
    const p2: [number, number, number] = [
      interpolate(leaderReveal, [0.5, 1], [1.55, 2.02], {
        extrapolateLeft: "clamp",
        extrapolateRight: "clamp",
      }),
      -0.72,
      0.1,
    ];
    return leaderReveal > 0.5 ? [p0, p1, p2] : [p0, p1];
  }, [leaderReveal]);

  return (
    <group>
      {/* 3D CAD perspective floor grid */}
      <gridHelper
        args={[26, 26, accentColor, "#1B2A44"]}
        position={[0, -1.38, 0]}
      />

      {/* Subtle floating floor contact shadow disc */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.36, 0]}>
        <circleGeometry args={[1.65, 48]} />
        <meshBasicMaterial color="#02050B" transparent opacity={0.55} />
      </mesh>

      {/* Animated CAD telemetry floor rings */}
      <group position={[0, -1.34, 0]}>
        <mesh rotation={[-Math.PI / 2, 0, outerRingRot]}>
          <ringGeometry args={[1.72, 1.76, 72]} />
          <meshBasicMaterial
            color={accentColor}
            transparent
            opacity={0.55}
            side={THREE.DoubleSide}
          />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, innerRingRot]}>
          <ringGeometry args={[1.28, 1.31, 64, 1, 0, Math.PI * 1.45]} />
          <meshBasicMaterial
            color={secondaryAccentColor}
            transparent
            opacity={0.45}
            side={THREE.DoubleSide}
          />
        </mesh>
      </group>

      {/* Animated 3D accent callout rings & leader lines */}
      {showCalloutAccents ? (
        <group>
          <mesh
            position={[0, 0.12, -0.35]}
            rotation={[0.25, outerRingRot * 0.4, 0]}
          >
            <torusGeometry args={[1.92, 0.012, 16, 96]} />
            <meshBasicMaterial color={accentColor} transparent opacity={0.34} />
          </mesh>

          {leaderReveal > 0.04 ? (
            <>
              <Line
                points={leftLeaderPoints}
                color={accentColor}
                lineWidth={2}
                transparent
                opacity={0.85}
              />
              <mesh position={[-1.05, 0.35, 0.1]}>
                <circleGeometry args={[0.045, 20]} />
                <meshBasicMaterial color={accentColor} />
              </mesh>

              <Line
                points={rightLeaderPoints}
                color={secondaryAccentColor}
                lineWidth={2}
                transparent
                opacity={0.8}
              />
              <mesh position={[1.05, -0.25, 0.1]}>
                <circleGeometry args={[0.045, 20]} />
                <meshBasicMaterial color={secondaryAccentColor} />
              </mesh>
            </>
          ) : null}
        </group>
      ) : null}
    </group>
  );
};

/**
 * Reusable 1-to-1 3D Product Video Stage powered by @remotion/three.
 *
 * Strictly enforces 1-to-1 product accuracy:
 *   1. Real .glb/.gltf model (public/projects/<slug>/models/*.glb) via useGLTF
 *   2. Real 2.5D transparent .png cutout plane (public/projects/<slug>/product/*.png)
 *   Never constructs a fake product out of Three.js primitives.
 */
export const Product3DStage: React.FC<
  Product3DStageProps & { readonly children?: React.ReactNode }
> = ({
  projectSlug,
  modelPath,
  cutoutPath,
  forceCutoutFallback = false,
  slotLabel = "UPLOAD REAL .GLB OR .PNG CUTOUT",
  backgroundColor = "#080E1A",
  accentColor = "#38BDF8",
  secondaryAccentColor = "#F8FAFC",
  cameraMotion = "orbit",
  showCalloutAccents = true,
  targetSize = 2.6,
  width: widthOverride,
  height: heightOverride,
  children,
}) => {
  const { width: compWidth, height: compHeight } = useVideoConfig();
  const canvasWidth = widthOverride ?? compWidth;
  const canvasHeight = heightOverride ?? compHeight;

  const resolvedModelPath = forceCutoutFallback
    ? null
    : resolveProductModelPath(projectSlug, modelPath);
  const hasCutout = !resolvedModelPath && hasPublicAsset(cutoutPath);
  const is25D = !resolvedModelPath;

  return (
    <AbsoluteFill style={{ backgroundColor }}>
      <ThreeCanvas
        width={canvasWidth}
        height={canvasHeight}
        shadows
        dpr={[1, 2]}
        gl={{
          antialias: true,
          alpha: false,
          preserveDrawingBuffer: true,
        }}
        camera={{ fov: 36, near: 0.1, far: 100, position: [0, 1.15, 5.8] }}
      >
        <color attach="background" args={[backgroundColor]} />
        <fog attach="fog" args={[backgroundColor, 9, 24]} />

        <DeterministicCameraRig motion={cameraMotion} is25D={is25D} />

        {/* Deterministic studio 3-point + rim lighting (zero remote HDRI downloads) */}
        <ambientLight intensity={0.65} />
        <hemisphereLight args={["#E2E8F0", "#0A1224", 0.7]} />
        <directionalLight
          position={[4, 6, 5]}
          intensity={1.55}
          color="#FFFFFF"
          castShadow
        />
        <directionalLight
          position={[-4.5, 3, -3.5]}
          intensity={1.25}
          color={accentColor}
        />
        <pointLight
          position={[0, -0.5, 3.2]}
          intensity={0.55}
          color={secondaryAccentColor}
        />

        {/* Procedural 3D CAD studio floor, rings, and leader lines (non-product only) */}
        <StudioStageAccents
          accentColor={accentColor}
          secondaryAccentColor={secondaryAccentColor}
          showCalloutAccents={showCalloutAccents}
        />

        {/* Baked 1-frame contact shadow catcher (deterministic, no per-frame useFrame flicker) */}
        <ContactShadows
          position={[0, -1.35, 0]}
          opacity={0.52}
          scale={7.5}
          blur={2.4}
          far={4}
          frames={1}
          resolution={256}
          color="#000000"
        />

        {/* Optional reusable 3D scene layers (e.g. <WireframeHuman />) */}
        {children}

        {/* STRICT 1-TO-1 PRODUCT LAYER */}
        <Suspense fallback={null}>
          {resolvedModelPath ? (
            <GlbProductModel
              src={toAssetUrl(resolvedModelPath)}
              targetSize={targetSize}
              motion={cameraMotion}
            />
          ) : hasCutout && cutoutPath ? (
            <CutoutProductPlane
              src={toAssetUrl(cutoutPath)}
              targetSize={targetSize}
              motion={cameraMotion}
              accentColor={accentColor}
            />
          ) : null}
        </Suspense>
      </ThreeCanvas>

      {/* Clean non-product slot badge when neither .glb nor .png is uploaded yet */}
      {!resolvedModelPath && !hasCutout ? (
        <AbsoluteFill
          style={{
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              backgroundColor: "rgba(8, 14, 26, 0.86)",
              border: `2px dashed ${accentColor}`,
              borderRadius: 20,
              padding: "24px 32px",
              maxWidth: 680,
              textAlign: "center",
              color: "#F8FAFC",
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            }}
          >
            <div style={{ fontSize: 26, fontWeight: 700, color: accentColor }}>
              {slotLabel}
            </div>
            <div style={{ marginTop: 10, fontSize: 19, color: "#CBD5E1" }}>
              Drop real .glb into public/projects/{projectSlug ?? "<slug>"}/models/ or real .png into product/
            </div>
          </div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};
