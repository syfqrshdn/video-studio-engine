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
import type { UniversalCameraPreset, UniversalThemeId } from "./types";

export type CameraMotionPreset =
  | "orbit"
  | "push-in"
  | "parallax"
  | "turntable"
  | UniversalCameraPreset;

export type StudioThemePreset = {
  readonly id: UniversalThemeId;
  readonly backgroundColor: string;
  readonly floorColor: string;
  readonly floorRoughness: number;
  readonly floorMetalness: number;
  readonly showGrid: boolean;
  readonly gridPrimary: string;
  readonly gridSecondary: string;
  readonly accentColor: string;
  readonly secondaryAccentColor: string;
  readonly ambientIntensity: number;
  readonly hemiSky: string;
  readonly hemiGround: string;
  readonly hemiIntensity: number;
  readonly keyColor: string;
  readonly keyIntensity: number;
  readonly rimColor: string;
  readonly rimIntensity: number;
  readonly shadowOpacity: number;
  readonly showTelemetryRings: boolean;
  readonly showLeaderLines: boolean;
  readonly cutoutHaloOpacity: number;
  /** Matching 2D safe-zone overlay tokens for UniversalProductVideo */
  readonly ui: {
    readonly isLight: boolean;
    readonly surface: string;
    readonly surfaceSolid: string;
    readonly border: string;
    readonly textPrimary: string;
    readonly textSecondary: string;
    readonly accent: string;
    readonly accentText: string;
    readonly pillBg: string;
    readonly pillText: string;
  };
};

export const STUDIO_THEMES: Record<UniversalThemeId, StudioThemePreset> = {
  "cad-blueprint": {
    id: "cad-blueprint",
    backgroundColor: "#081121",
    floorColor: "#0A1529",
    floorRoughness: 0.85,
    floorMetalness: 0.15,
    showGrid: true,
    gridPrimary: "#38BDF8",
    gridSecondary: "#1D3254",
    accentColor: "#38BDF8",
    secondaryAccentColor: "#F8FAFC",
    ambientIntensity: 0.65,
    hemiSky: "#E0F2FE",
    hemiGround: "#07101F",
    hemiIntensity: 0.72,
    keyColor: "#FFFFFF",
    keyIntensity: 1.55,
    rimColor: "#38BDF8",
    rimIntensity: 1.3,
    shadowOpacity: 0.55,
    showTelemetryRings: true,
    showLeaderLines: true,
    cutoutHaloOpacity: 0.18,
    ui: {
      isLight: false,
      surface: "rgba(9, 20, 40, 0.84)",
      surfaceSolid: "#0D1D38",
      border: "rgba(56, 189, 248, 0.45)",
      textPrimary: "#F8FAFC",
      textSecondary: "#94A3B8",
      accent: "#38BDF8",
      accentText: "#04111F",
      pillBg: "rgba(56, 189, 248, 0.16)",
      pillText: "#E0F2FE",
    },
  },
  "luxury-dark": {
    id: "luxury-dark",
    backgroundColor: "#0D0E12",
    floorColor: "#14161D",
    floorRoughness: 0.24,
    floorMetalness: 0.68,
    showGrid: false,
    gridPrimary: "#E2C275",
    gridSecondary: "#232630",
    accentColor: "#E2C275",
    secondaryAccentColor: "#F4F4F5",
    ambientIntensity: 0.52,
    hemiSky: "#F8FAFC",
    hemiGround: "#090A0D",
    hemiIntensity: 0.55,
    keyColor: "#FFFDF7",
    keyIntensity: 1.75,
    rimColor: "#E2C275",
    rimIntensity: 1.45,
    shadowOpacity: 0.62,
    showTelemetryRings: true,
    showLeaderLines: false,
    cutoutHaloOpacity: 0.16,
    ui: {
      isLight: false,
      surface: "rgba(18, 19, 24, 0.84)",
      surfaceSolid: "#16181F",
      border: "rgba(226, 194, 117, 0.42)",
      textPrimary: "#FAF8F5",
      textSecondary: "#A1A1AA",
      accent: "#E2C275",
      accentText: "#12100B",
      pillBg: "rgba(226, 194, 117, 0.15)",
      pillText: "#F7E7BE",
    },
  },
  "clean-studio": {
    id: "clean-studio",
    backgroundColor: "#F5F5F2",
    floorColor: "#EFEFE9",
    floorRoughness: 0.92,
    floorMetalness: 0.04,
    showGrid: false,
    gridPrimary: "#D4D4D8",
    gridSecondary: "#E4E4E7",
    accentColor: "#111215",
    secondaryAccentColor: "#71717A",
    ambientIntensity: 1.05,
    hemiSky: "#FFFFFF",
    hemiGround: "#E7E5E4",
    hemiIntensity: 0.95,
    keyColor: "#FFFFFF",
    keyIntensity: 1.25,
    rimColor: "#E4E4E7",
    rimIntensity: 0.75,
    shadowOpacity: 0.34,
    showTelemetryRings: false,
    showLeaderLines: false,
    cutoutHaloOpacity: 0,
    ui: {
      isLight: true,
      surface: "rgba(255, 255, 255, 0.90)",
      surfaceSolid: "#FFFFFF",
      border: "rgba(17, 18, 21, 0.18)",
      textPrimary: "#111215",
      textSecondary: "#52525B",
      accent: "#111215",
      accentText: "#FFFFFF",
      pillBg: "rgba(17, 18, 21, 0.07)",
      pillText: "#111215",
    },
  },
  "warm-lifestyle": {
    id: "warm-lifestyle",
    backgroundColor: "#EDE3D5",
    floorColor: "#E5D8C6",
    floorRoughness: 0.88,
    floorMetalness: 0.05,
    showGrid: false,
    gridPrimary: "#C86D4B",
    gridSecondary: "#D9C7B0",
    accentColor: "#C86D4B",
    secondaryAccentColor: "#4A3B31",
    ambientIntensity: 0.95,
    hemiSky: "#FFF8EB",
    hemiGround: "#D6C3AC",
    hemiIntensity: 0.88,
    keyColor: "#FFF1D0",
    keyIntensity: 1.4,
    rimColor: "#F5C28B",
    rimIntensity: 0.95,
    shadowOpacity: 0.38,
    showTelemetryRings: false,
    showLeaderLines: false,
    cutoutHaloOpacity: 0,
    ui: {
      isLight: true,
      surface: "rgba(250, 246, 240, 0.90)",
      surfaceSolid: "#FAF6F0",
      border: "rgba(74, 59, 49, 0.22)",
      textPrimary: "#1F1A17",
      textSecondary: "#63554B",
      accent: "#C86D4B",
      accentText: "#FFFFFF",
      pillBg: "rgba(200, 109, 75, 0.14)",
      pillText: "#7C351B",
    },
  },
};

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
   * Optional second real product asset (.png or .glb) for `split-compare` beats.
   */
  readonly compareCutoutPath?: string;
  readonly compareModelPath?: string;
  /**
   * Set true if the operator rejects a generated .glb mesh during audit-sheet
   * review to immediately force the 1-to-1 2.5D real .png cutout fallback.
   */
  readonly forceCutoutFallback?: boolean;
  /** Visual studio theme preset (default: "cad-blueprint"). */
  readonly theme?: UniversalThemeId;
  /** Label shown only if neither a .glb model nor a .png cutout is present yet. */
  readonly slotLabel?: string;
  /** Suppress missing-product placeholder card on beats that exclusively showcase <WireframeHuman />. */
  readonly hideProductPlaceholder?: boolean;
  /** Optional backdrop color override (defaults to active theme). */
  readonly backgroundColor?: string;
  /** Optional accent color override (defaults to active theme). */
  readonly accentColor?: string;
  /** Optional secondary highlight color override (defaults to active theme). */
  readonly secondaryAccentColor?: string;
  /** Deterministic frame-driven camera behavior. */
  readonly cameraMotion?: CameraMotionPreset;
  /** Optional human-framing override for diagonal 3/4 safe-zone camera sweeps. */
  readonly humanCameraMode?: "single" | "split-compare";
  /** Whether to render animated 3D callout rings & leader lines (defaults to active theme). */
  readonly showCalloutAccents?: boolean;
  /** Uniform target size in Three.js world units for auto-scaled .glb or .png. */
  readonly targetSize?: number;
  /** Optional explicit width/height override (defaults to composition width/height). */
  readonly width?: number;
  readonly height?: number;
  /** Optional child 3D elements inside ThreeCanvas (e.g. <WireframeHuman />). */
  readonly children?: React.ReactNode;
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
  readonly humanCameraMode?: "single" | "split-compare";
}> = ({ motion, is25D, humanCameraMode }) => {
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
    let lookY = 0.08;
    // Shift camera target slightly right along camera-right so world origin (0, y, 0)
    // lands centered inside the TikTok safe zone ([60..907px], center = 483.5px).
    let safeZoneRightShift = 0.08;

    if (humanCameraMode === "split-compare") {
      // Pulled-back diagonal 3/4 angle so both lifters stay 100% inside the green safe zone
      // with zero left-edge clipping or right-rail overlap, and feet sit cleanly above pills.
      azimuth = interpolate(t, [0, 1], [0.34, 0.44]);
      radius = interpolate(t, [0, 1], [8.55, 8.15]);
      camY = interpolate(t, [0, 1], [1.18, 1.02]);
      lookY = -0.58;
      safeZoneRightShift = 0.2;
    } else if (humanCameraMode === "single") {
      // Diagonal 3/4 angle showing squatting lumbar spine + pulsing amber lower-back ring.
      azimuth = interpolate(t, [0, 1], [0.54, 0.8]);
      radius = interpolate(t, [0, 1], [7.6, 7.1]);
      camY = interpolate(t, [0, 1], [1.15, 0.92]);
      lookY = -0.42;
      safeZoneRightShift = 0.16;
    } else if (motion === "push-in" || motion === "macro-push") {
      azimuth = interpolate(t, [0, 1], [-0.14, 0.14]);
      radius = interpolate(t, [0, 1], [6.35, 4.45]);
      camY = interpolate(t, [0, 1], [1.28, 0.68]);
    } else if (motion === "parallax" || motion === "side-sweep") {
      const sweepMax = is25D ? 0.25 : 0.48;
      azimuth = interpolate(t, [0, 1], [-sweepMax, sweepMax]);
      radius = interpolate(t, [0, 1], [5.85, 5.15]);
      camY = interpolate(t, [0, 1], [0.92, 1.12]);
    } else if (motion === "split-compare") {
      azimuth = interpolate(t, [0, 1], [-0.1, 0.1]);
      radius = interpolate(t, [0, 1], [6.9, 6.45]);
      camY = interpolate(t, [0, 1], [1.05, 0.92]);
      safeZoneRightShift = 0.14;
    } else if (motion === "turntable") {
      azimuth = 0;
      radius = interpolate(t, [0, 1], [5.7, 5.2]);
      camY = 1.0;
    } else {
      // "orbit" / "hero-orbit"
      const maxAngle = is25D ? 0.26 : 0.64;
      azimuth = interpolate(t, [0, 1], [-maxAngle, maxAngle]);
      radius = interpolate(t, [0, 1], [6.1, 4.95]);
      camY = interpolate(t, [0, 1], [1.28, 0.84]);
    }

    const lookX = Math.cos(azimuth) * safeZoneRightShift;
    const lookZ = -Math.sin(azimuth) * safeZoneRightShift;
    const camX = lookX + Math.sin(azimuth) * radius;
    const camZ = lookZ + Math.cos(azimuth) * radius;

    camera.position.set(camX, camY, camZ);
    camera.lookAt(lookX, lookY, lookZ);
    camera.updateProjectionMatrix();
  }, [camera, motion, is25D, humanCameraMode, t]);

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
  readonly positionX?: number;
}> = ({ src, targetSize, motion, positionX = 0 }) => {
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
      : motion === "hero-orbit" || motion === "orbit"
        ? interpolate(frame, [0, endFrame], [-0.32, 0.42])
        : interpolate(frame, [0, endFrame], [-0.18, 0.22]);
  const floatY = Math.sin((frame / fps) * Math.PI * 1.1) * 0.06 + 0.12;

  return (
    <group position={[positionX, floatY, 0]} rotation={[0, rotationY, 0]}>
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
  readonly haloOpacity: number;
  readonly positionX?: number;
}> = ({
  src,
  targetSize,
  motion,
  accentColor,
  haloOpacity,
  positionX = 0,
}) => {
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
      : motion === "split-compare"
        ? interpolate(frame, [0, endFrame], [-0.06, 0.06])
        : interpolate(frame, [0, endFrame], [-0.1, 0.1]);
  const floatY = Math.sin((frame / fps) * Math.PI * 1.05) * 0.065 + 0.14;

  if (!loaded) {
    return null;
  }

  return (
    <group position={[positionX, floatY, 0]} rotation={[0, swayY, 0]}>
      {/* Soft luminous studio halo behind dark product cutouts on dark themes */}
      {haloOpacity > 0 ? (
        <>
          <mesh position={[0, 0, -0.18]}>
            <circleGeometry args={[Math.max(loaded.width, loaded.height) * 0.62, 48]} />
            <meshBasicMaterial
              color={accentColor}
              transparent
              opacity={haloOpacity * 0.78}
              depthWrite={false}
            />
          </mesh>
          <mesh position={[0, 0, -0.12]}>
            <circleGeometry args={[Math.max(loaded.width, loaded.height) * 0.44, 48]} />
            <meshBasicMaterial
              color="#FFFFFF"
              transparent
              opacity={haloOpacity}
              depthWrite={false}
            />
          </mesh>
        </>
      ) : null}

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
 * Floor cyclorama, optional CAD perspective grid, telemetry base rings, and
 * animated 3D callout leader lines. NEVER fabricates a sellable product.
 */
const StudioStageAccents: React.FC<{
  readonly themePreset: StudioThemePreset;
  readonly accentColor: string;
  readonly secondaryAccentColor: string;
  readonly showCalloutAccents: boolean;
}> = ({
  themePreset,
  accentColor,
  secondaryAccentColor,
  showCalloutAccents,
}) => {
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
      {/* Seamless studio floor (matte cyclorama or subtle reflective luxury floor) */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.4, 0]} receiveShadow>
        <planeGeometry args={[36, 36]} />
        <meshStandardMaterial
          color={themePreset.floorColor}
          roughness={themePreset.floorRoughness}
          metalness={themePreset.floorMetalness}
        />
      </mesh>

      {/* 3D CAD perspective floor grid (enabled for cad-blueprint) */}
      {themePreset.showGrid ? (
        <gridHelper
          args={[26, 26, accentColor, themePreset.gridSecondary]}
          position={[0, -1.38, 0]}
        />
      ) : null}

      {/* Subtle floating floor contact shadow disc */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -1.36, 0]}>
        <circleGeometry args={[1.65, 48]} />
        <meshBasicMaterial
          color="#02050B"
          transparent
          opacity={themePreset.ui.isLight ? 0.12 : 0.48}
        />
      </mesh>

      {/* Animated telemetry / luxury halo rings on floor */}
      {themePreset.showTelemetryRings ? (
        <group position={[0, -1.34, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, outerRingRot]}>
            <ringGeometry args={[1.72, 1.755, 72]} />
            <meshBasicMaterial
              color={accentColor}
              transparent
              opacity={themePreset.id === "luxury-dark" ? 0.35 : 0.55}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, innerRingRot]}>
            <ringGeometry args={[1.28, 1.308, 64, 1, 0, Math.PI * 1.45]} />
            <meshBasicMaterial
              color={secondaryAccentColor}
              transparent
              opacity={themePreset.id === "luxury-dark" ? 0.25 : 0.45}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      ) : null}

      {/* Animated 3D accent callout rings & leader lines */}
      {showCalloutAccents ? (
        <group>
          <mesh
            position={[0, 0.12, -0.35]}
            rotation={[0.25, outerRingRot * 0.4, 0]}
          >
            <torusGeometry args={[1.92, 0.012, 16, 96]} />
            <meshBasicMaterial color={accentColor} transparent opacity={0.32} />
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
 * Supports 4 built-in studio themes (`cad-blueprint`, `luxury-dark`,
 * `clean-studio`, `warm-lifestyle`) and strictly enforces 1-to-1 product fidelity:
 *   1. Real .glb/.gltf model (public/projects/<slug>/models/*.glb) via useGLTF
 *   2. Real 2.5D transparent .png cutout plane (public/projects/<slug>/product/*.png)
 *   Never constructs a fake product out of Three.js primitives.
 */
export const Product3DStage: React.FC<Product3DStageProps> = ({
  projectSlug,
  modelPath,
  cutoutPath,
  compareCutoutPath,
  compareModelPath,
  forceCutoutFallback = false,
  theme = "cad-blueprint",
  slotLabel = "UPLOAD REAL .GLB OR .PNG CUTOUT",
  hideProductPlaceholder = false,
  backgroundColor: bgOverride,
  accentColor: accentOverride,
  secondaryAccentColor: secondaryOverride,
  cameraMotion = "orbit",
  humanCameraMode,
  showCalloutAccents: calloutsOverride,
  targetSize = 2.6,
  width: widthOverride,
  height: heightOverride,
  children,
}) => {
  const { width: compWidth, height: compHeight } = useVideoConfig();
  const canvasWidth = widthOverride ?? compWidth;
  const canvasHeight = heightOverride ?? compHeight;

  const themePreset = STUDIO_THEMES[theme];
  const backgroundColor = bgOverride ?? themePreset.backgroundColor;
  const accentColor = accentOverride ?? themePreset.accentColor;
  const secondaryAccentColor = secondaryOverride ?? themePreset.secondaryAccentColor;
  const showCalloutAccents = calloutsOverride ?? themePreset.showLeaderLines;

  const resolvedModelPath =
    hideProductPlaceholder || forceCutoutFallback
      ? null
      : resolveProductModelPath(projectSlug, modelPath);
  const hasCutout =
    !hideProductPlaceholder && !resolvedModelPath && hasPublicAsset(cutoutPath);

  const isSplitCompare =
    !hideProductPlaceholder &&
    (hasPublicAsset(compareModelPath) || hasPublicAsset(compareCutoutPath));
  const resolvedCompareModel =
    !hideProductPlaceholder &&
    !forceCutoutFallback &&
    compareModelPath &&
    hasPublicAsset(compareModelPath)
      ? compareModelPath
      : null;
  const hasCompareCutout =
    !hideProductPlaceholder &&
    !resolvedCompareModel &&
    hasPublicAsset(compareCutoutPath);

  const is25D = !resolvedModelPath;
  const primaryOffsetX = isSplitCompare ? -0.78 : 0;
  const compareOffsetX = 0.78;
  const effectiveSize = isSplitCompare ? targetSize * 0.58 : targetSize;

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

        <DeterministicCameraRig
          motion={cameraMotion}
          is25D={is25D}
          humanCameraMode={humanCameraMode}
        />

        {/* Theme-calibrated 3-point + soft-box rim studio lighting (zero remote HDRI fetches) */}
        <ambientLight intensity={themePreset.ambientIntensity} />
        <hemisphereLight
          args={[
            themePreset.hemiSky,
            themePreset.hemiGround,
            themePreset.hemiIntensity,
          ]}
        />
        <directionalLight
          position={[4, 6, 5]}
          intensity={themePreset.keyIntensity}
          color={themePreset.keyColor}
          castShadow
        />
        <directionalLight
          position={[-4.5, 3, -3.5]}
          intensity={themePreset.rimIntensity}
          color={accentColor}
        />
        <pointLight
          position={[0, -0.5, 3.2]}
          intensity={themePreset.ui.isLight ? 0.35 : 0.6}
          color={secondaryAccentColor}
        />

        {/* Procedural 3D studio environment (non-product only) */}
        <StudioStageAccents
          themePreset={themePreset}
          accentColor={accentColor}
          secondaryAccentColor={secondaryAccentColor}
          showCalloutAccents={showCalloutAccents}
        />

        {/* Baked 1-frame contact shadow catcher (deterministic, no per-frame flicker) */}
        <ContactShadows
          position={[0, -1.35, 0]}
          opacity={themePreset.shadowOpacity}
          scale={7.5}
          blur={2.5}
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
              key={resolvedModelPath}
              src={toAssetUrl(resolvedModelPath)}
              targetSize={effectiveSize}
              motion={cameraMotion}
              positionX={primaryOffsetX}
            />
          ) : hasCutout && cutoutPath ? (
            <CutoutProductPlane
              key={cutoutPath}
              src={toAssetUrl(cutoutPath)}
              targetSize={effectiveSize}
              motion={cameraMotion}
              accentColor={accentColor}
              haloOpacity={themePreset.cutoutHaloOpacity}
              positionX={primaryOffsetX}
            />
          ) : null}

          {isSplitCompare ? (
            resolvedCompareModel ? (
              <GlbProductModel
                src={toAssetUrl(resolvedCompareModel)}
                targetSize={effectiveSize}
                motion={cameraMotion}
                positionX={compareOffsetX}
              />
            ) : hasCompareCutout && compareCutoutPath ? (
              <CutoutProductPlane
                src={toAssetUrl(compareCutoutPath)}
                targetSize={effectiveSize}
                motion={cameraMotion}
                accentColor={accentColor}
                haloOpacity={themePreset.cutoutHaloOpacity}
                positionX={compareOffsetX}
              />
            ) : null
          ) : null}
        </Suspense>
      </ThreeCanvas>

      {/* Clean non-product slot badge when neither .glb nor .png is uploaded yet */}
      {!hideProductPlaceholder && !resolvedModelPath && !hasCutout ? (
        <AbsoluteFill
          style={{
            alignItems: "center",
            justifyContent: "center",
            pointerEvents: "none",
          }}
        >
          <div
            style={{
              backgroundColor: themePreset.ui.surface,
              border: `2px dashed ${accentColor}`,
              borderRadius: 20,
              padding: "24px 32px",
              maxWidth: 680,
              textAlign: "center",
              color: themePreset.ui.textPrimary,
              fontFamily: "ui-monospace, SFMono-Regular, Menlo, monospace",
            }}
          >
            <div style={{ fontSize: 26, fontWeight: 700, color: accentColor }}>
              {slotLabel}
            </div>
            <div
              style={{
                marginTop: 10,
                fontSize: 19,
                color: themePreset.ui.textSecondary,
              }}
            >
              Drop real .glb into public/projects/{projectSlug ?? "<slug>"}/models/ or real .png into product/
            </div>
          </div>
        </AbsoluteFill>
      ) : null}
    </AbsoluteFill>
  );
};
