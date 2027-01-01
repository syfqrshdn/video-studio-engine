import "@react-three/fiber";
import type React from "react";
import { useEffect, useMemo } from "react";
import * as THREE from "three";
import type { RigAnchor, Stage3DProp } from "../../schema/projectSchema";
import {
  degToRad,
  resolvePropWorldOrigin,
  simulateDanglingStrap,
  type Vec3Tuple,
} from "../rigKinematics";
import {
  AVATAR_ACCENT_EDGE,
  AVATAR_CHARCOAL,
  AVATAR_SUBTLE_EDGE,
  WireframePart,
} from "./wireframeMaterials";

export type SchematicPropsRendererProps = {
  readonly props: readonly Stage3DProp[];
  readonly anchors: Record<RigAnchor, Vec3Tuple>;
  readonly currentFrame: number;
  readonly fps: number;
  readonly sampleAnchorAtFrame: (anchor: RigAnchor, frame: number) => Vec3Tuple;
  readonly accentColor?: string;
};

const CableProp: React.FC<{
  readonly prop: Stage3DProp;
  readonly anchors: Record<RigAnchor, Vec3Tuple>;
  readonly accentColor: string;
}> = ({ prop, anchors, accentColor }) => {
  const from = prop.from ?? [0.85, 1.5, -0.4];
  const to =
    prop.to ??
    resolvePropWorldOrigin(
      prop.anchor === "world" ? "wristR" : prop.anchor,
      anchors,
      prop.position,
    );

  const { mid, length, quaternion } = useMemo(() => {
    const start = new THREE.Vector3(from[0], from[1], from[2]);
    const end = new THREE.Vector3(to[0], to[1], to[2]);
    const dir = new THREE.Vector3().subVectors(end, start);
    const len = Math.max(0.01, dir.length());
    const midpoint = new THREE.Vector3().addVectors(start, end).multiplyScalar(0.5);
    const quat = new THREE.Quaternion().setFromUnitVectors(
      new THREE.Vector3(0, 1, 0),
      dir.clone().normalize(),
    );
    return { mid: midpoint, length: len, quaternion: quat };
  }, [from[0], from[1], from[2], to[0], to[1], to[2]]);

  const cableColor = prop.color ?? AVATAR_SUBTLE_EDGE;
  const pulleyColor = prop.accent_color ?? accentColor;

  return (
    <group>
      {/* Pulley Wheel & Housing at Cable Origin */}
      <WireframePart
        position={[from[0], from[1], from[2]]}
        rotation={[0, Math.PI / 2, 0]}
        edgeColor={pulleyColor}
        edgeOpacity={0.9}
      >
        <torusGeometry args={[0.12, 0.025, 8, 18]} />
      </WireframePart>
      {/* Taut Cable Segment */}
      <mesh position={[mid.x, mid.y, mid.z]} quaternion={quaternion}>
        <cylinderGeometry args={[0.014, 0.014, length, 8, 1]} />
        <meshStandardMaterial
          color={cableColor}
          emissive={cableColor}
          emissiveIntensity={0.28}
          roughness={0.4}
          metalness={0.65}
        />
      </mesh>
      {/* Anchor Carabiner / D-Ring Node */}
      <WireframePart
        position={[to[0], to[1], to[2]]}
        edgeColor={pulleyColor}
        edgeOpacity={0.92}
      >
        <octahedronGeometry args={[0.055, 0]} />
      </WireframePart>
    </group>
  );
};

/**
 * Multi-segment dangling strap ribbon mesh driven strictly by deterministic
 * frame-based damped pendulum math (`simulateDanglingStrap`) so it sways
 * realistically with zero render jitter.
 */
const DanglingStrapProp: React.FC<{
  readonly prop: Stage3DProp;
  readonly currentFrame: number;
  readonly fps: number;
  readonly sampleAnchorAtFrame: (anchor: RigAnchor, frame: number) => Vec3Tuple;
  readonly accentColor: string;
}> = ({ prop, currentFrame, fps, sampleAnchorAtFrame, accentColor }) => {
  const targetAnchor: RigAnchor =
    prop.anchor === "world" ? "wristR" : prop.anchor;
  const ribbonWidth = prop.width ?? 0.075;
  const halfW = ribbonWidth / 2;

  const geometry = useMemo(() => {
    const sim = simulateDanglingStrap(
      currentFrame,
      fps,
      (f) => {
        const base = sampleAnchorAtFrame(targetAnchor, f);
        if (!prop.position) return base;
        return [
          base[0] + prop.position[0],
          base[1] + prop.position[1],
          base[2] + prop.position[2],
        ];
      },
      {
        length: prop.length ?? 0.54,
        segments: prop.segments ?? 10,
        damping: prop.damping ?? 0.62,
        gravity: prop.gravity ?? 9.81,
      },
    );

    const pts = sim.points;
    const segCount = pts.length - 1;
    const positions = new Float32Array(pts.length * 2 * 3);
    const indices: number[] = [];

    for (let i = 0; i < pts.length; i += 1) {
      const [x, y, z] = pts[i];
      // Taper slightly at the strap tip for a crisp fabric/nylon silhouette
      const wScale = 1 - (i / Math.max(1, segCount)) * 0.12;
      const hw = halfW * wScale;
      const baseIdx = i * 6;
      positions[baseIdx] = x - hw;
      positions[baseIdx + 1] = y;
      positions[baseIdx + 2] = z + 0.008;

      positions[baseIdx + 3] = x + hw;
      positions[baseIdx + 4] = y;
      positions[baseIdx + 5] = z + 0.008;
    }

    for (let i = 0; i < segCount; i += 1) {
      const a = i * 2;
      const b = i * 2 + 1;
      const c = (i + 1) * 2;
      const d = (i + 1) * 2 + 1;
      indices.push(a, c, b, b, c, d);
    }

    const geom = new THREE.BufferGeometry();
    geom.setAttribute("position", new THREE.BufferAttribute(positions, 3));
    geom.setIndex(indices);
    geom.computeVertexNormals();
    return geom;
  }, [
    currentFrame,
    fps,
    targetAnchor,
    prop.length,
    prop.segments,
    prop.damping,
    prop.gravity,
    prop.position?.[0],
    prop.position?.[1],
    prop.position?.[2],
    halfW,
    sampleAnchorAtFrame,
  ]);

  useEffect(() => {
    return () => {
      geometry.dispose();
    };
  }, [geometry]);

  const fillColor = prop.color ?? AVATAR_CHARCOAL;
  const edgeColor = prop.accent_color ?? accentColor;

  return (
    <group>
      <mesh geometry={geometry}>
        <meshStandardMaterial
          color={fillColor}
          roughness={0.85}
          metalness={0.12}
          side={THREE.DoubleSide}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
      </mesh>
      <mesh geometry={geometry}>
        <meshBasicMaterial
          color={edgeColor}
          wireframe
          transparent
          opacity={0.85}
          side={THREE.DoubleSide}
        />
      </mesh>
    </group>
  );
};

/**
 * Renders schematic 3D props (`cable`, `bar`, `box`, `cylinder`, `belt`, `dangling_strap`)
 * attached cleanly to world coordinates or articulated rig joint anchors.
 */
export const SchematicPropsRenderer: React.FC<SchematicPropsRendererProps> = ({
  props,
  anchors,
  currentFrame,
  fps,
  sampleAnchorAtFrame,
  accentColor = AVATAR_ACCENT_EDGE,
}) => {
  if (props.length === 0) return null;

  return (
    <group>
      {props.map((prop, idx) => {
        if (prop.type === "cable") {
          return (
            <CableProp
              key={`prop-cable-${idx}`}
              prop={prop}
              anchors={anchors}
              accentColor={accentColor}
            />
          );
        }

        if (prop.type === "dangling_strap") {
          return (
            <DanglingStrapProp
              key={`prop-strap-${idx}`}
              prop={prop}
              currentFrame={currentFrame}
              fps={fps}
              sampleAnchorAtFrame={sampleAnchorAtFrame}
              accentColor={accentColor}
            />
          );
        }

        const pos = resolvePropWorldOrigin(prop.anchor, anchors, prop.position);
        const rot: [number, number, number] = prop.rotation
          ? [
              degToRad(prop.rotation[0]),
              degToRad(prop.rotation[1]),
              degToRad(prop.rotation[2]),
            ]
          : [0, 0, 0];
        const edgeColor = prop.accent_color ?? prop.color ?? accentColor;

        if (prop.type === "bar") {
          const barLen = prop.length ?? 0.9;
          const barRadius = prop.width ?? 0.032;
          return (
            <WireframePart
              key={`prop-bar-${idx}`}
              position={[pos[0], pos[1], pos[2]]}
              rotation={[rot[0], rot[1], rot[2] + Math.PI / 2]}
              edgeColor={edgeColor}
              edgeOpacity={0.85}
            >
              <cylinderGeometry args={[barRadius, barRadius, barLen, 10, 4]} />
            </WireframePart>
          );
        }

        if (prop.type === "box") {
          const size = prop.size ?? [0.42, 0.28, 0.28];
          return (
            <WireframePart
              key={`prop-box-${idx}`}
              position={[pos[0], pos[1], pos[2]]}
              rotation={rot}
              edgeColor={edgeColor}
              edgeOpacity={0.82}
            >
              <boxGeometry args={[size[0], size[1], size[2], 3, 2, 2]} />
            </WireframePart>
          );
        }

        if (prop.type === "cylinder") {
          const radius = prop.width ?? 0.16;
          const height = prop.length ?? 0.42;
          return (
            <WireframePart
              key={`prop-cyl-${idx}`}
              position={[pos[0], pos[1], pos[2]]}
              rotation={rot}
              edgeColor={edgeColor}
              edgeOpacity={0.82}
            >
              <cylinderGeometry args={[radius, radius, height, 12, 3]} />
            </WireframePart>
          );
        }

        // `belt`: contoured waist/support belt band + buckle
        const beltAnchor: RigAnchor =
          prop.anchor === "world" ? "waist" : prop.anchor;
        const beltPos = resolvePropWorldOrigin(beltAnchor, anchors, prop.position);
        return (
          <group
            key={`prop-belt-${idx}`}
            position={[beltPos[0], beltPos[1], beltPos[2]]}
            rotation={rot}
          >
            <WireframePart
              scale={[1.18, 1.0, 0.74]}
              edgeColor={edgeColor}
              edgeOpacity={0.94}
            >
              <cylinderGeometry args={[0.355, 0.355, prop.width ?? 0.24, 20, 2]} />
            </WireframePart>
            <WireframePart
              position={[0, 0, 0.265]}
              edgeColor={edgeColor}
              edgeOpacity={0.95}
            >
              <boxGeometry args={[0.18, 0.14, 0.05, 2, 2, 1]} />
            </WireframePart>
          </group>
        );
      })}
    </group>
  );
};
