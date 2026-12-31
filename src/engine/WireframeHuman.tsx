import "@react-three/fiber";
import type React from "react";
import { Suspense, useEffect, useLayoutEffect, useMemo } from "react";
import { Line, useFBX } from "@react-three/drei";
import { staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { clone as cloneSkinnedObject } from "three/examples/jsm/utils/SkeletonUtils.js";
import { hasPublicAsset } from "./MediaStage";
import type { WireframeCompareMode } from "./types";

export const SHARED_HUMANS_DIR = "shared/models/humans";

/**
 * Standard anatomical zones normalized to model height (0 = feet, 1 = crown).
 * Reusable across any fitness, recovery, or posture product.
 */
export type HumanHighlightZoneId =
  | "core"
  | "lower-back"
  | "hips"
  | "knees"
  | "shoulders"
  | "neck";

export type HumanHighlightSpec = {
  readonly zone: HumanHighlightZoneId;
  /** Ring glow color (default: "#38BDF8" cyan or "#F59E0B" amber warning). */
  readonly color?: string;
  /** Optional vertical override ratio (0..1 of targetHeight). */
  readonly yRatio?: number;
  /** Optional ring radius override in world units. */
  readonly radius?: number;
  /** Optional slight ring tilt around X axis (radians). */
  readonly tiltX?: number;
  /** Whether the highlight ring pulses gently with the frame clock (default: true). */
  readonly pulse?: boolean;
  /** Renders a thicker double 360° bracing ring halo (used for belted core brace). */
  readonly bracing360?: boolean;
};

const ZONE_PRESETS: Record<
  HumanHighlightZoneId,
  { readonly yRatio: number; readonly radiusRatio: number; readonly defaultColor: string }
> = {
  core: { yRatio: 0.56, radiusRatio: 0.21, defaultColor: "#22D3EE" },
  "lower-back": { yRatio: 0.53, radiusRatio: 0.22, defaultColor: "#F59E0B" },
  hips: { yRatio: 0.47, radiusRatio: 0.23, defaultColor: "#38BDF8" },
  knees: { yRatio: 0.28, radiusRatio: 0.2, defaultColor: "#F59E0B" },
  shoulders: { yRatio: 0.8, radiusRatio: 0.26, defaultColor: "#38BDF8" },
  neck: { yRatio: 0.87, radiusRatio: 0.13, defaultColor: "#38BDF8" },
};

export type WireframeHumanProps = {
  /**
   * Filename under public/shared/models/humans/ (e.g. "squat.fbx", "deadlift.fbx",
   * "walking.fbx") OR a full path relative to public/.
   */
  readonly animation: string;
  /**
   * Single figure (default) or reusable side-by-side comparison from the same .fbx:
   * - Left: 0.75x speed + pulsing amber warning ring on lower back
   * - Right: 1.0x speed + glowing cyan 360° core bracing ring around waist
   */
  readonly compareMode?: WireframeCompareMode;
  /** Normalized standing height in Three.js world units (default: 2.15). */
  readonly targetHeight?: number;
  /** Primary blueprint scanline color (default: cyan "#38BDF8"). */
  readonly wireframeColor?: string;
  /** Subtle Fresnel rim glow color (default: bright cyan "#67E8F9"). */
  readonly emissiveColor?: string;
  /** Scanline intensity scalar (default: 0.92). */
  readonly opacity?: number;
  /** Animation playback speed multiplier in single mode (default: 1). */
  readonly playbackRate?: number;
  /** Left figure speed in split-compare mode (default: 0.75). */
  readonly leftPlaybackRate?: number;
  /** Right figure speed in split-compare mode (default: 1.0). */
  readonly rightPlaybackRate?: number;
  /** Tight horizontal separation in world units for split-compare mode (default: 1.18). */
  readonly splitSpacing?: number;
  /** Starting frame offset into the FBX animation clip (default: 0). */
  readonly frameOffset?: number;
  /** Whether to loop the Mixamo animation seamlessly (default: true). */
  readonly loop?: boolean;
  /** Index of animation clip inside the FBX file (default: 0). */
  readonly clipIndex?: number;
  /** World-space position of the character's grounded feet [x, y, z]. */
  readonly position?: readonly [number, number, number];
  /** World-space Euler rotation [x, y, z] in radians. */
  readonly rotation?: readonly [number, number, number];
  /** Optional glowing 3D anatomical highlight rings (used in single mode). */
  readonly highlights?: readonly HumanHighlightSpec[];
};

const normalizePublicPath = (p: string): string => p.replace(/^\/+/, "");

export const resolveHumanAssetPath = (animation: string): string => {
  const clean = normalizePublicPath(animation);
  if (clean.includes("/")) {
    return clean;
  }
  return `${SHARED_HUMANS_DIR}/${clean}`;
};

/**
 * Checks synchronously whether a Mixamo .fbx exists under public/shared/models/humans/.
 */
export const hasHumanAnimation = (animation: string): boolean => {
  return hasPublicAsset(resolveHumanAssetPath(animation));
};

/**
 * Builds a sleek dark matte architectural mannequin material with crisp horizontal
 * cyan blueprint scanlines and glowing Fresnel rim edges via `onBeforeCompile`.
 * Preserves 100% of Three.js native skeletal skinning (`USE_SKINNING`) with zero
 * messy triangle wireframe artifacts in headless Chromium WebGL (`swangle`).
 */
const createBlueprintMannequinMaterial = ({
  baseColor,
  scanColor,
  rimColor,
  scanFreq = 14.0,
  scanStrength = 0.88,
  rimStrength = 1.45,
}: {
  readonly baseColor: string;
  readonly scanColor: string;
  readonly rimColor: string;
  readonly scanFreq?: number;
  readonly scanStrength?: number;
  readonly rimStrength?: number;
}): THREE.MeshStandardMaterial => {
  const mat = new THREE.MeshStandardMaterial({
    color: new THREE.Color(baseColor),
    roughness: 0.82,
    metalness: 0.12,
    emissive: new THREE.Color("#000000"),
  });

  mat.onBeforeCompile = (shader) => {
    shader.uniforms.uScanColor = { value: new THREE.Color(scanColor) };
    shader.uniforms.uRimColor = { value: new THREE.Color(rimColor) };
    shader.uniforms.uScanFreq = { value: scanFreq };
    shader.uniforms.uScanStrength = { value: scanStrength };
    shader.uniforms.uRimStrength = { value: rimStrength };

    shader.vertexShader = shader.vertexShader
      .replace(
        "#include <common>",
        [
          "#include <common>",
          "varying vec3 vBpWorldPos;",
          "varying vec3 vBpViewNormal;",
          "varying vec3 vBpViewDir;",
        ].join("\n"),
      )
      .replace(
        "#include <project_vertex>",
        [
          "#include <project_vertex>",
          "vBpWorldPos = (modelMatrix * vec4(transformed, 1.0)).xyz;",
          "vBpViewNormal = normalize(transformedNormal);",
          "vBpViewDir = normalize(-mvPosition.xyz);",
        ].join("\n"),
      );

    shader.fragmentShader = shader.fragmentShader
      .replace(
        "#include <common>",
        [
          "#include <common>",
          "uniform vec3 uScanColor;",
          "uniform vec3 uRimColor;",
          "uniform float uScanFreq;",
          "uniform float uScanStrength;",
          "uniform float uRimStrength;",
          "varying vec3 vBpWorldPos;",
          "varying vec3 vBpViewNormal;",
          "varying vec3 vBpViewDir;",
        ].join("\n"),
      )
      .replace(
        "#include <emissivemap_fragment>",
        [
          "#include <emissivemap_fragment>",
          // Crisp horizontal cyan blueprint scanlines (world Y)
          "float bpPhase = fract(vBpWorldPos.y * uScanFreq);",
          "float bpDist = min(bpPhase, 1.0 - bpPhase);",
          "float bpLine = 1.0 - smoothstep(0.030, 0.085, bpDist);",
          // Accent elevation contour every 4th scanline
          "float bpMajorPhase = fract(vBpWorldPos.y * (uScanFreq * 0.25));",
          "float bpMajorDist = min(bpMajorPhase, 1.0 - bpMajorPhase);",
          "float bpMajor = 1.0 - smoothstep(0.020, 0.052, bpMajorDist);",
          // Smooth glowing Fresnel rim edge highlight
          "vec3 bpN = normalize(vBpViewNormal);",
          "vec3 bpV = normalize(vBpViewDir);",
          "float bpFresnel = pow(1.0 - clamp(abs(dot(bpN, bpV)), 0.0, 1.0), 2.35);",
          "totalEmissiveRadiance += uScanColor * (bpLine * 0.78 + bpMajor * 0.55) * uScanStrength;",
          "totalEmissiveRadiance += uRimColor * bpFresnel * uRimStrength;",
        ].join("\n"),
      );
  };

  mat.customProgramCacheKey = () => "blueprint-scanline-mannequin-v1";
  return mat;
};

/**
 * Deterministic 3D anatomical highlight rings driven strictly by useCurrentFrame().
 */
const AnatomicalHighlightRings: React.FC<{
  readonly highlights: readonly HumanHighlightSpec[];
  readonly targetHeight: number;
}> = ({ highlights, targetHeight }) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  if (highlights.length === 0) {
    return null;
  }

  return (
    <group>
      {highlights.map((spec, idx) => {
        const preset = ZONE_PRESETS[spec.zone];
        const y = (spec.yRatio ?? preset.yRatio) * targetHeight;
        const radius = spec.radius ?? preset.radiusRatio * targetHeight;
        const color = spec.color ?? preset.defaultColor;
        const pulseEnabled = spec.pulse ?? true;

        const phase = (frame / fps) * Math.PI * 2.4 + idx * 0.7;
        const pulseScale = pulseEnabled ? 1 + Math.sin(phase) * 0.055 : 1;
        const spinZ = (frame / fps) * 0.95 * (idx % 2 === 0 ? 1 : -1);

        return (
          <group
            key={`${spec.zone}-${idx}`}
            position={[0, y, spec.zone === "lower-back" ? -0.04 : 0]}
            rotation={[spec.tiltX ?? 0, 0, 0]}
            scale={[pulseScale, 1, pulseScale]}
          >
            {/* Primary glowing torus highlight ring */}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry
                args={[radius, spec.bracing360 ? 0.022 : 0.02, 16, 72]}
              />
              <meshBasicMaterial color={color} transparent opacity={0.96} />
            </mesh>

            {/* 360° rigid-wall bracing band for belted core highlight */}
            {spec.bracing360 ? (
              <>
                <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.085, 0]}>
                  <torusGeometry args={[radius * 1.03, 0.012, 12, 64]} />
                  <meshBasicMaterial color="#E0F2FE" transparent opacity={0.88} />
                </mesh>
                <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.085, 0]}>
                  <torusGeometry args={[radius * 1.03, 0.012, 12, 64]} />
                  <meshBasicMaterial color="#E0F2FE" transparent opacity={0.88} />
                </mesh>
                <mesh>
                  <cylinderGeometry
                    args={[radius * 1.01, radius * 1.01, 0.17, 48, 1, true]}
                  />
                  <meshBasicMaterial
                    color={color}
                    transparent
                    opacity={0.22}
                    side={THREE.DoubleSide}
                    depthWrite={false}
                  />
                </mesh>
              </>
            ) : null}

            {/* Outer counter-rotating segmented telemetry halo */}
            <mesh rotation={[-Math.PI / 2, 0, spinZ]}>
              <ringGeometry
                args={[radius * 1.14, radius * 1.21, 64, 1, 0, Math.PI * 1.55]}
              />
              <meshBasicMaterial
                color={color}
                transparent
                opacity={0.62}
                side={THREE.DoubleSide}
              />
            </mesh>

            {/* Soft radial plane glow */}
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[radius * 0.72, radius * 1.06, 48]} />
              <meshBasicMaterial
                color={color}
                transparent
                opacity={0.24}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
          </group>
        );
      })}
    </group>
  );
};

/**
 * Single skinned Mixamo scanline-mannequin instance driven 100% deterministically
 * by `useCurrentFrame()`.
 */
const ScanlineHumanInstance: React.FC<{
  readonly fbx: THREE.Group;
  readonly targetHeight: number;
  readonly baseColor: string;
  readonly scanColor: string;
  readonly rimColor: string;
  readonly scanStrength: number;
  readonly rimStrength: number;
  readonly playbackRate: number;
  readonly frameOffset: number;
  readonly loop: boolean;
  readonly clipIndex: number;
  readonly position: readonly [number, number, number];
  readonly rotation: readonly [number, number, number];
  readonly highlights: readonly HumanHighlightSpec[];
}> = ({
  fbx,
  targetHeight,
  baseColor,
  scanColor,
  rimColor,
  scanStrength,
  rimStrength,
  playbackRate,
  frameOffset,
  loop,
  clipIndex,
  position,
  rotation,
  highlights,
}) => {
  const frame = useCurrentFrame();
  const { fps } = useVideoConfig();

  const mannequinMaterial = useMemo(
    () =>
      createBlueprintMannequinMaterial({
        baseColor,
        scanColor,
        rimColor,
        scanFreq: 14.0,
        scanStrength,
        rimStrength,
      }),
    [baseColor, scanColor, rimColor, scanStrength, rimStrength],
  );

  useEffect(() => {
    return () => {
      mannequinMaterial.dispose();
    };
  }, [mannequinMaterial]);

  const clip = useMemo(() => {
    const clips = fbx.animations ?? [];
    if (clips.length === 0) return null;
    return clips[Math.min(clipIndex, clips.length - 1)] ?? clips[0];
  }, [fbx.animations, clipIndex]);

  const { clonedRoot, mixer, scaleFactor, offset } = useMemo(() => {
    const cloned = cloneSkinnedObject(fbx);
    cloned.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.material = mannequinMaterial;
        mesh.castShadow = true;
        mesh.receiveShadow = false;
        mesh.frustumCulled = false;
      }
    });

    const m = new THREE.AnimationMixer(cloned);
    if (clip) {
      const action = m.clipAction(clip);
      action.reset();
      action.play();
      m.setTime(0);
    }
    cloned.updateMatrixWorld(true);

    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    // Guard against empty skinned boxes (Mixamo default standing height ~175cm)
    const validHeight = Number.isFinite(size.y) && size.y > 0.1;
    const s = validHeight ? targetHeight / size.y : targetHeight / 175;
    const off: [number, number, number] = validHeight
      ? [-center.x * s, -box.min.y * s, -center.z * s]
      : [0, 0, 0];

    return { clonedRoot: cloned, mixer: m, scaleFactor: s, offset: off };
  }, [fbx, clip, targetHeight, mannequinMaterial]);

  useEffect(() => {
    return () => {
      mixer.stopAllAction();
      mixer.uncacheRoot(clonedRoot);
    };
  }, [mixer, clonedRoot]);

  // Strictly frame-driven deterministic pose evaluation (NEVER useFrame clock time).
  useLayoutEffect(() => {
    if (!clip || clip.duration <= 0) {
      return;
    }
    const rawTime = ((frame + frameOffset) / fps) * playbackRate;
    const seekTime = loop
      ? ((rawTime % clip.duration) + clip.duration) % clip.duration
      : Math.min(Math.max(0, rawTime), clip.duration);

    mixer.setTime(seekTime);
    clonedRoot.updateMatrixWorld(true);
  }, [mixer, clip, clonedRoot, frame, frameOffset, fps, playbackRate, loop]);

  return (
    <group
      position={[position[0], position[1], position[2]]}
      rotation={[rotation[0], rotation[1], rotation[2]]}
    >
      <group position={offset} scale={[scaleFactor, scaleFactor, scaleFactor]}>
        <primitive object={clonedRoot} />
      </group>

      <AnatomicalHighlightRings
        highlights={highlights}
        targetHeight={targetHeight}
      />
    </group>
  );
};

/**
 * Inner FBX loader supporting both `single` and reusable `split-compare` modes.
 */
const WireframeHumanLoaded: React.FC<{
  readonly src: string;
  readonly compareMode: WireframeCompareMode;
  readonly targetHeight: number;
  readonly wireframeColor: string;
  readonly emissiveColor: string;
  readonly opacity: number;
  readonly playbackRate: number;
  readonly leftPlaybackRate: number;
  readonly rightPlaybackRate: number;
  readonly splitSpacing: number;
  readonly frameOffset: number;
  readonly loop: boolean;
  readonly clipIndex: number;
  readonly position: readonly [number, number, number];
  readonly rotation: readonly [number, number, number];
  readonly highlights: readonly HumanHighlightSpec[];
}> = ({
  src,
  compareMode,
  targetHeight,
  wireframeColor,
  emissiveColor,
  opacity,
  playbackRate,
  leftPlaybackRate,
  rightPlaybackRate,
  splitSpacing,
  frameOffset,
  loop,
  clipIndex,
  position,
  rotation,
  highlights,
}) => {
  const fbx = useFBX(src);

  if (compareMode === "split-compare") {
    const halfSpan = splitSpacing / 2;
    const splitHeight = targetHeight;
    // Compensate depth slightly for the diagonal 3/4 camera (+X, +Z) so both lifters
    // sit at identical camera distance with equal scale and zero overlap.
    const diagDepthOffset = 0.22;
    const dividerPoints: ReadonlyArray<[number, number, number]> = [
      [position[0], position[1], position[2] + 0.08],
      [position[0], position[1] + splitHeight + 0.12, position[2] + 0.08],
    ];

    return (
      <group>
        {/* LEFT (e.g. BELTLESS): 0.75x speed + amber lower-back warning ring */}
        <ScanlineHumanInstance
          fbx={fbx}
          targetHeight={splitHeight}
          baseColor="#0B1220"
          scanColor="#7DD3FC"
          rimColor="#F59E0B"
          scanStrength={opacity * 0.62}
          rimStrength={1.05}
          playbackRate={leftPlaybackRate}
          frameOffset={frameOffset}
          loop={loop}
          clipIndex={clipIndex}
          position={[position[0] - halfSpan, position[1], position[2] + diagDepthOffset]}
          rotation={[rotation[0], rotation[1] - 0.42, rotation[2]]}
          highlights={[
            {
              zone: "lower-back",
              color: "#F59E0B",
              pulse: true,
            },
          ]}
        />

        {/* Subtle vertical 3D telemetry divider */}
        <Line
          points={dividerPoints}
          color={wireframeColor}
          lineWidth={1.5}
          transparent
          opacity={0.38}
        />

        {/* RIGHT (e.g. BELTED): 1.0x speed + glowing cyan 360° core bracing ring */}
        <ScanlineHumanInstance
          fbx={fbx}
          targetHeight={splitHeight}
          baseColor="#0A1628"
          scanColor={wireframeColor}
          rimColor={emissiveColor}
          scanStrength={opacity * 0.95}
          rimStrength={1.55}
          playbackRate={rightPlaybackRate}
          frameOffset={frameOffset}
          loop={loop}
          clipIndex={clipIndex}
          position={[position[0] + halfSpan, position[1], position[2] - diagDepthOffset]}
          rotation={[rotation[0], rotation[1] - 0.42, rotation[2]]}
          highlights={[
            {
              zone: "core",
              color: "#22D3EE",
              pulse: true,
              bracing360: true,
            },
          ]}
        />
      </group>
    );
  }

  return (
    <ScanlineHumanInstance
      fbx={fbx}
      targetHeight={targetHeight}
      baseColor="#0B1626"
      scanColor={wireframeColor}
      rimColor={emissiveColor}
      scanStrength={opacity * 0.92}
      rimStrength={1.45}
      playbackRate={playbackRate}
      frameOffset={frameOffset}
      loop={loop}
      clipIndex={clipIndex}
      position={position}
      rotation={[rotation[0], rotation[1] - 0.25, rotation[2]]}
      highlights={highlights}
    />
  );
};

/**
 * Reusable technical blueprint scanline human figure powered by Mixamo .fbx animations
 * (`public/shared/models/humans/`). Mount inside `<ThreeCanvas>` (or as a child of
 * `<Product3DStage />`).
 *
 * Supports:
 * - `compareMode="single"` (default): single matte scanline mannequin with optional highlight rings
 * - `compareMode="split-compare"`: two side-by-side 3/4-angled mannequins (left 0.75x + amber
 *   lower-back warning ring, right 1.0x + glowing cyan 360° core bracing ring)
 *
 * Fail-safe: returns `null` cleanly if the requested `.fbx` file has not been uploaded yet.
 */
export const WireframeHuman: React.FC<WireframeHumanProps> = ({
  animation,
  compareMode = "single",
  targetHeight = 2.15,
  wireframeColor = "#38BDF8",
  emissiveColor = "#67E8F9",
  opacity = 0.92,
  playbackRate = 1,
  leftPlaybackRate = 0.75,
  rightPlaybackRate = 1.0,
  splitSpacing = 1.18,
  frameOffset = 0,
  loop = true,
  clipIndex = 0,
  position = [0, -1.35, 0],
  rotation = [0, 0, 0],
  highlights = [],
}) => {
  const assetPath = resolveHumanAssetPath(animation);
  if (!hasPublicAsset(assetPath)) {
    return null;
  }

  return (
    <Suspense fallback={null}>
      <WireframeHumanLoaded
        src={staticFile(assetPath)}
        compareMode={compareMode}
        targetHeight={targetHeight}
        wireframeColor={wireframeColor}
        emissiveColor={emissiveColor}
        opacity={opacity}
        playbackRate={playbackRate}
        leftPlaybackRate={leftPlaybackRate}
        rightPlaybackRate={rightPlaybackRate}
        splitSpacing={splitSpacing}
        frameOffset={frameOffset}
        loop={loop}
        clipIndex={clipIndex}
        position={position}
        rotation={rotation}
        highlights={highlights}
      />
    </Suspense>
  );
};
