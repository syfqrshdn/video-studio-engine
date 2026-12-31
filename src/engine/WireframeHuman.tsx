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
  core: { yRatio: 0.56, radiusRatio: 0.24, defaultColor: "#38BDF8" },
  "lower-back": { yRatio: 0.53, radiusRatio: 0.25, defaultColor: "#F59E0B" },
  hips: { yRatio: 0.47, radiusRatio: 0.26, defaultColor: "#38BDF8" },
  knees: { yRatio: 0.28, radiusRatio: 0.22, defaultColor: "#F59E0B" },
  shoulders: { yRatio: 0.80, radiusRatio: 0.29, defaultColor: "#38BDF8" },
  neck: { yRatio: 0.87, radiusRatio: 0.14, defaultColor: "#38BDF8" },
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
  /** Normalized standing height in Three.js world units (default: 2.5). */
  readonly targetHeight?: number;
  /** Primary glowing wireframe color (default: cyan "#38BDF8"). */
  readonly wireframeColor?: string;
  /** Secondary highlight emissive color (default: crisp cool white "#E0F2FE"). */
  readonly emissiveColor?: string;
  /** Wireframe opacity (default: 0.88). */
  readonly opacity?: number;
  /** Animation playback speed multiplier in single mode (default: 1). */
  readonly playbackRate?: number;
  /** Left figure speed in split-compare mode (default: 0.75). */
  readonly leftPlaybackRate?: number;
  /** Right figure speed in split-compare mode (default: 1.0). */
  readonly rightPlaybackRate?: number;
  /** Horizontal separation in world units for split-compare mode (default: 1.85). */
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
            position={[0, y, 0]}
            rotation={[spec.tiltX ?? 0, 0, 0]}
            scale={[pulseScale, 1, pulseScale]}
          >
            {/* Primary glowing torus highlight ring */}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry
                args={[radius, spec.bracing360 ? 0.024 : 0.018, 16, 72]}
              />
              <meshBasicMaterial color={color} transparent opacity={0.95} />
            </mesh>

            {/* Secondary vertical 360° rigid-wall bracing band for belted core highlight */}
            {spec.bracing360 ? (
              <>
                <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, 0.09, 0]}>
                  <torusGeometry args={[radius * 1.03, 0.012, 12, 64]} />
                  <meshBasicMaterial color="#E0F2FE" transparent opacity={0.85} />
                </mesh>
                <mesh rotation={[Math.PI / 2, 0, 0]} position={[0, -0.09, 0]}>
                  <torusGeometry args={[radius * 1.03, 0.012, 12, 64]} />
                  <meshBasicMaterial color="#E0F2FE" transparent opacity={0.85} />
                </mesh>
              </>
            ) : null}

            {/* Outer counter-rotating segmented telemetry halo */}
            <mesh rotation={[-Math.PI / 2, 0, spinZ]}>
              <ringGeometry
                args={[radius * 1.14, radius * 1.2, 64, 1, 0, Math.PI * 1.55]}
              />
              <meshBasicMaterial
                color={color}
                transparent
                opacity={0.58}
                side={THREE.DoubleSide}
              />
            </mesh>

            {/* Soft radial plane glow */}
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[radius * 0.74, radius * 1.06, 48]} />
              <meshBasicMaterial
                color={color}
                transparent
                opacity={0.22}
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
 * Single skinned Mixamo wireframe instance driven 100% deterministically by useCurrentFrame().
 */
const WireframeHumanInstance: React.FC<{
  readonly fbx: THREE.Group;
  readonly targetHeight: number;
  readonly wireframeColor: string;
  readonly opacity: number;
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
  wireframeColor,
  opacity,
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

  // MeshBasicMaterial wireframe stays uniformly luminous in headless software WebGL (swangle)
  const wireMaterial = useMemo(
    () =>
      new THREE.MeshBasicMaterial({
        color: new THREE.Color(wireframeColor),
        wireframe: true,
        transparent: true,
        opacity,
      }),
    [wireframeColor, opacity],
  );

  useEffect(() => {
    return () => {
      wireMaterial.dispose();
    };
  }, [wireMaterial]);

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
        mesh.material = wireMaterial;
        mesh.castShadow = false;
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
  }, [fbx, clip, targetHeight, wireMaterial]);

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
    const splitHeight = targetHeight * 0.92;
    const dividerPoints: ReadonlyArray<[number, number, number]> = [
      [position[0], position[1], position[2] + 0.15],
      [position[0], position[1] + splitHeight + 0.3, position[2] + 0.15],
    ];

    return (
      <group>
        {/* LEFT (e.g. BELTLESS): 0.75x speed + amber lower-back warning ring */}
        <WireframeHumanInstance
          fbx={fbx}
          targetHeight={splitHeight}
          wireframeColor="#CBD5E1"
          opacity={opacity * 0.85}
          playbackRate={leftPlaybackRate}
          frameOffset={frameOffset}
          loop={loop}
          clipIndex={clipIndex}
          position={[position[0] - halfSpan, position[1], position[2]]}
          rotation={[rotation[0], rotation[1] + 0.28, rotation[2]]}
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
          opacity={0.35}
        />

        {/* RIGHT (e.g. BELTED): 1.0x speed + glowing cyan 360° core bracing ring */}
        <WireframeHumanInstance
          fbx={fbx}
          targetHeight={splitHeight}
          wireframeColor={wireframeColor}
          opacity={opacity}
          playbackRate={rightPlaybackRate}
          frameOffset={frameOffset}
          loop={loop}
          clipIndex={clipIndex}
          position={[position[0] + halfSpan, position[1], position[2]]}
          rotation={[rotation[0], rotation[1] - 0.28, rotation[2]]}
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
    <WireframeHumanInstance
      fbx={fbx}
      targetHeight={targetHeight}
      wireframeColor={wireframeColor}
      opacity={opacity}
      playbackRate={playbackRate}
      frameOffset={frameOffset}
      loop={loop}
      clipIndex={clipIndex}
      position={position}
      rotation={rotation}
      highlights={highlights}
    />
  );
};

/**
 * Reusable glowing wireframe human figure powered by Mixamo .fbx animations
 * in `public/shared/models/humans/` (e.g. `squat.fbx`, `deadlift.fbx`, `walking.fbx`).
 *
 * Supports `compareMode="single"` (default) and `compareMode="split-compare"`
 * (two side-by-side cloned rigs: left at 0.75x with amber lower-back warning ring,
 * right at 1.0x with glowing cyan 360° core bracing ring).
 *
 * Must be rendered inside a Remotion `<ThreeCanvas>`.
 * Animation playback and anatomical highlight rings are 100% deterministic
 * via `useCurrentFrame()` (zero `useFrame` clock drift).
 */
export const WireframeHuman: React.FC<WireframeHumanProps> = ({
  animation,
  compareMode = "single",
  targetHeight = 2.5,
  wireframeColor = "#38BDF8",
  opacity = 0.88,
  playbackRate = 1,
  leftPlaybackRate = 0.75,
  rightPlaybackRate = 1.0,
  splitSpacing = 1.85,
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
