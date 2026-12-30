import "@react-three/fiber";
import type React from "react";
import { Suspense, useEffect, useLayoutEffect, useMemo } from "react";
import { useFBX } from "@react-three/drei";
import { staticFile, useCurrentFrame, useVideoConfig } from "remotion";
import * as THREE from "three";
import { clone as cloneSkinnedObject } from "three/examples/jsm/utils/SkeletonUtils.js";
import { hasPublicAsset } from "./MediaStage";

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
  /** Ring glow color (default: "#38BDF8" cyan or "#EF4444" crimson alert). */
  readonly color?: string;
  /** Optional vertical override ratio (0..1 of targetHeight). */
  readonly yRatio?: number;
  /** Optional ring radius override in world units. */
  readonly radius?: number;
  /** Optional slight ring tilt around X axis (radians). */
  readonly tiltX?: number;
  /** Whether the highlight ring pulses gently with the frame clock (default: true). */
  readonly pulse?: boolean;
};

const ZONE_PRESETS: Record<
  HumanHighlightZoneId,
  { readonly yRatio: number; readonly radiusRatio: number; readonly defaultColor: string }
> = {
  core: { yRatio: 0.56, radiusRatio: 0.24, defaultColor: "#38BDF8" },
  "lower-back": { yRatio: 0.53, radiusRatio: 0.25, defaultColor: "#EF4444" },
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
  /** Normalized standing height in Three.js world units (default: 2.5). */
  readonly targetHeight?: number;
  /** Primary glowing wireframe color (default: cyan "#38BDF8"). */
  readonly wireframeColor?: string;
  /** Secondary highlight emissive color (default: crisp cool white "#E0F2FE"). */
  readonly emissiveColor?: string;
  /** Wireframe opacity (default: 0.86). */
  readonly opacity?: number;
  /** Animation playback speed multiplier (default: 1). */
  readonly playbackRate?: number;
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
  /** Optional glowing 3D anatomical highlight rings (lower back, knees, core, etc.). */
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

        const phase = (frame / fps) * Math.PI * 2.2 + idx * 0.7;
        const pulseScale = pulseEnabled ? 1 + Math.sin(phase) * 0.045 : 1;
        const spinZ = (frame / fps) * 0.9 * (idx % 2 === 0 ? 1 : -1);

        return (
          <group
            key={`${spec.zone}-${idx}`}
            position={[0, y, 0]}
            rotation={[spec.tiltX ?? 0, 0, 0]}
            scale={[pulseScale, 1, pulseScale]}
          >
            {/* Primary glowing torus highlight ring */}
            <mesh rotation={[Math.PI / 2, 0, 0]}>
              <torusGeometry args={[radius, 0.016, 16, 72]} />
              <meshBasicMaterial color={color} transparent opacity={0.92} />
            </mesh>

            {/* Outer counter-rotating segmented telemetry halo */}
            <mesh rotation={[-Math.PI / 2, 0, spinZ]}>
              <ringGeometry
                args={[radius * 1.12, radius * 1.17, 64, 1, 0, Math.PI * 1.55]}
              />
              <meshBasicMaterial
                color={color}
                transparent
                opacity={0.52}
                side={THREE.DoubleSide}
              />
            </mesh>

            {/* Soft radial plane glow */}
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[radius * 0.78, radius * 1.04, 48]} />
              <meshBasicMaterial
                color={color}
                transparent
                opacity={0.18}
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
 * Inner FBX loader & deterministic AnimationMixer driver.
 * Mounted only after verifying the .fbx asset exists in public/.
 */
const WireframeHumanLoaded: React.FC<{
  readonly src: string;
  readonly targetHeight: number;
  readonly wireframeColor: string;
  readonly emissiveColor: string;
  readonly opacity: number;
  readonly playbackRate: number;
  readonly frameOffset: number;
  readonly loop: boolean;
  readonly clipIndex: number;
  readonly position: readonly [number, number, number];
  readonly rotation: readonly [number, number, number];
  readonly highlights: readonly HumanHighlightSpec[];
}> = ({
  src,
  targetHeight,
  wireframeColor,
  emissiveColor,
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
  const fbx = useFBX(src);

  const wireMaterial = useMemo(
    () =>
      new THREE.MeshStandardMaterial({
        color: new THREE.Color(wireframeColor),
        emissive: new THREE.Color(emissiveColor),
        emissiveIntensity: 0.7,
        wireframe: true,
        transparent: true,
        opacity,
        roughness: 0.25,
        metalness: 0.1,
      }),
    [wireframeColor, emissiveColor, opacity],
  );

  useEffect(() => {
    return () => {
      wireMaterial.dispose();
    };
  }, [wireMaterial]);

  const { clonedRoot, scaleFactor, offset } = useMemo(() => {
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

    const box = new THREE.Box3().setFromObject(cloned);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const rawHeight = Math.max(size.y, 0.001);
    const s = targetHeight / rawHeight;

    // Center X/Z to origin and ground feet cleanly at y = 0
    const off: [number, number, number] = [
      -center.x * s,
      -box.min.y * s,
      -center.z * s,
    ];

    return { clonedRoot: cloned, scaleFactor: s, offset: off };
  }, [fbx, targetHeight, wireMaterial]);

  const clip = useMemo(() => {
    const clips = fbx.animations ?? [];
    if (clips.length === 0) return null;
    return clips[Math.min(clipIndex, clips.length - 1)] ?? clips[0];
  }, [fbx.animations, clipIndex]);

  const mixer = useMemo(() => {
    const m = new THREE.AnimationMixer(clonedRoot);
    if (clip) {
      const action = m.clipAction(clip);
      action.reset();
      action.play();
    }
    return m;
  }, [clonedRoot, clip]);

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
 * Reusable glowing wireframe human figure powered by Mixamo .fbx animations
 * in `public/shared/models/humans/` (e.g. `squat.fbx`, `deadlift.fbx`, `walking.fbx`).
 *
 * Must be rendered inside a Remotion `<ThreeCanvas>`.
 * Animation playback and anatomical highlight rings are 100% deterministic
 * via `useCurrentFrame()` (zero `useFrame` clock drift).
 */
export const WireframeHuman: React.FC<WireframeHumanProps> = ({
  animation,
  targetHeight = 2.5,
  wireframeColor = "#38BDF8",
  emissiveColor = "#E0F2FE",
  opacity = 0.86,
  playbackRate = 1,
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
        targetHeight={targetHeight}
        wireframeColor={wireframeColor}
        emissiveColor={emissiveColor}
        opacity={opacity}
        playbackRate={playbackRate}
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
