import "@react-three/fiber";
import type React from "react";
import type { Stage3DAvatarPosition } from "../../schema/projectSchema";
import {
  DEFAULT_RIG_POSE,
  RIG_BONE_OFFSETS,
  degToRad,
  type ResolvedHighlight,
  type ResolvedRigPose,
  type Vec3Tuple,
} from "../rigKinematics";
import {
  AVATAR_ACCENT_EDGE,
  AVATAR_SUBTLE_EDGE,
  WireframePart,
  resolveAvatarTransform,
  type AvatarTransform,
} from "./wireframeMaterials";

export type WireframeBodyProps = {
  readonly avatarPosition: Stage3DAvatarPosition;
  readonly progress: number;
  readonly accentColor?: string;
  readonly pose?: ResolvedRigPose;
  readonly highlightMap?: Record<string, ResolvedHighlight>;
  readonly transformOverride?: AvatarTransform;
};

function toRadTuple(deg: Vec3Tuple): [number, number, number] {
  return [degToRad(deg[0]), degToRad(deg[1]), degToRad(deg[2])];
}

function pickHighlight(
  map: Record<string, ResolvedHighlight> | undefined,
  ...keys: string[]
): ResolvedHighlight | undefined {
  if (!map) return undefined;
  for (const k of keys) {
    if (map[k]) return map[k];
  }
  return undefined;
}

/**
 * Universal, category-agnostic 12-joint articulated 3D wireframe human rig:
 *   Controllable joints: `spine`, `neck`, `shoulderL/R`, `elbowL/R`,
 *   `wristL/R`, `hipL/R`, `kneeL/R`.
 *
 * Uses exact shared bone offsets (`RIG_BONE_OFFSETS`) so schematic props
 * (`cable`, `bar`, `belt`, `dangling_strap`) align precisely with moving joints.
 */
export const WireframeBody: React.FC<WireframeBodyProps> = ({
  avatarPosition,
  progress,
  accentColor = AVATAR_ACCENT_EDGE,
  pose = DEFAULT_RIG_POSE,
  highlightMap,
  transformOverride,
}) => {
  const transform =
    transformOverride ??
    resolveAvatarTransform("wireframe_body", avatarPosition, progress);

  const chestHl = pickHighlight(highlightMap, "chest", "upper_back");
  const coreHl = pickHighlight(highlightMap, "core", "lower_back");
  const lowerBackHl = pickHighlight(highlightMap, "lower_back", "core");
  const deltLHl = pickHighlight(highlightMap, "lateral_deltL", "shoulderL");
  const deltRHl = pickHighlight(highlightMap, "lateral_deltR", "shoulderR");
  const upperArmLHl = pickHighlight(highlightMap, "tricepL", "bicepL");
  const upperArmRHl = pickHighlight(highlightMap, "tricepR", "bicepR");
  const forearmLHl = pickHighlight(highlightMap, "forearmL");
  const forearmRHl = pickHighlight(highlightMap, "forearmR");
  const wristLHl = pickHighlight(highlightMap, "wristL");
  const wristRHl = pickHighlight(highlightMap, "wristR");
  const hipLHl = pickHighlight(highlightMap, "hipL");
  const hipRHl = pickHighlight(highlightMap, "hipR");
  const quadLHl = pickHighlight(highlightMap, "quadL");
  const quadRHl = pickHighlight(highlightMap, "quadR");
  const kneeLHl = pickHighlight(highlightMap, "kneeL");
  const kneeRHl = pickHighlight(highlightMap, "kneeR");

  return (
    <group
      position={[
        transform.position[0],
        transform.position[1],
        transform.position[2],
      ]}
      rotation={[
        transform.rotation[0],
        transform.rotation[1],
        transform.rotation[2],
      ]}
      scale={transform.scale}
    >
      {/* Pelvis / Hips Base */}
      <WireframePart
        position={[0, -0.22, 0]}
        scale={[1.12, 1.0, 0.66]}
        edgeColor={AVATAR_SUBTLE_EDGE}
        edgeOpacity={0.65}
        highlight={hipLHl ?? hipRHl ?? lowerBackHl}
      >
        <cylinderGeometry args={[0.32, 0.39, 0.34, 14, 3]} />
      </WireframePart>

      {/* Waist / Core Reference Band */}
      <WireframePart
        position={[
          RIG_BONE_OFFSETS.waist[0],
          RIG_BONE_OFFSETS.waist[1],
          RIG_BONE_OFFSETS.waist[2],
        ]}
        scale={[1.12, 1.0, 0.68]}
        edgeColor={accentColor}
        edgeOpacity={0.9}
        highlight={coreHl}
      >
        <cylinderGeometry args={[0.335, 0.335, 0.2, 18, 2]} />
      </WireframePart>

      {/* SPINE JOINT (upper torso, neck/head, and both articulated arms) */}
      <group
        position={[
          RIG_BONE_OFFSETS.spine[0],
          RIG_BONE_OFFSETS.spine[1],
          RIG_BONE_OFFSETS.spine[2],
        ]}
        rotation={toRadTuple(pose.spine)}
      >
        {/* Mid Core / Lumbar */}
        <WireframePart
          position={[0, 0.18, 0]}
          scale={[1.08, 1.0, 0.64]}
          edgeColor={AVATAR_SUBTLE_EDGE}
          edgeOpacity={0.68}
          highlight={coreHl ?? lowerBackHl}
        >
          <cylinderGeometry args={[0.34, 0.31, 0.4, 14, 3]} />
        </WireframePart>

        {/* Upper Chest / Athletic Torso */}
        <WireframePart
          position={[0, 0.66, 0]}
          scale={[1.18, 1.0, 0.66]}
          edgeColor={AVATAR_SUBTLE_EDGE}
          edgeOpacity={0.7}
          highlight={chestHl}
        >
          <cylinderGeometry args={[0.47, 0.34, 0.74, 14, 5]} />
        </WireframePart>

        {/* Collar / Clavicle Accent Ring */}
        <WireframePart
          position={[0, 1.03, 0]}
          rotation={[Math.PI / 2, 0, 0]}
          edgeColor={accentColor}
          edgeOpacity={0.85}
        >
          <torusGeometry args={[0.17, 0.018, 6, 18]} />
        </WireframePart>

        {/* NECK JOINT + HEAD */}
        <group
          position={[
            RIG_BONE_OFFSETS.neck[0],
            RIG_BONE_OFFSETS.neck[1],
            RIG_BONE_OFFSETS.neck[2],
          ]}
          rotation={toRadTuple(pose.neck)}
        >
          <WireframePart
            position={[0, 0.09, 0]}
            edgeColor={AVATAR_SUBTLE_EDGE}
            edgeOpacity={0.62}
          >
            <cylinderGeometry args={[0.11, 0.135, 0.2, 10, 2]} />
          </WireframePart>
          <WireframePart
            position={[0, 0.38, 0]}
            scale={[0.88, 1.08, 0.94]}
            edgeColor={AVATAR_SUBTLE_EDGE}
            edgeOpacity={0.55}
          >
            <icosahedronGeometry args={[0.25, 1]} />
          </WireframePart>
        </group>

        {/* LEFT ARM CHAIN: shoulderL -> elbowL -> wristL -> handL */}
        <group
          position={[
            RIG_BONE_OFFSETS.shoulderL[0],
            RIG_BONE_OFFSETS.shoulderL[1],
            RIG_BONE_OFFSETS.shoulderL[2],
          ]}
          rotation={toRadTuple(pose.shoulderL)}
        >
          <WireframePart
            edgeColor={accentColor}
            edgeOpacity={0.78}
            highlight={deltLHl}
          >
            <icosahedronGeometry args={[0.155, 1]} />
          </WireframePart>
          {/* Upper Arm (Tricep / Bicep) */}
          <WireframePart
            position={[-0.04, -0.31, 0]}
            rotation={[0, 0, -0.12]}
            edgeColor={AVATAR_SUBTLE_EDGE}
            edgeOpacity={0.64}
            highlight={upperArmLHl}
          >
            <cylinderGeometry args={[0.125, 0.102, 0.62, 10, 4]} />
          </WireframePart>

          <group
            position={[
              RIG_BONE_OFFSETS.elbowL[0],
              RIG_BONE_OFFSETS.elbowL[1],
              RIG_BONE_OFFSETS.elbowL[2],
            ]}
            rotation={toRadTuple(pose.elbowL)}
          >
            <WireframePart edgeColor={AVATAR_SUBTLE_EDGE} edgeOpacity={0.72}>
              <icosahedronGeometry args={[0.105, 1]} />
            </WireframePart>
            {/* Forearm */}
            <WireframePart
              position={[0, -0.28, 0]}
              edgeColor={AVATAR_SUBTLE_EDGE}
              edgeOpacity={0.58}
              highlight={forearmLHl}
            >
              <cylinderGeometry args={[0.098, 0.076, 0.54, 10, 3]} />
            </WireframePart>

            <group
              position={[
                RIG_BONE_OFFSETS.wristL[0],
                RIG_BONE_OFFSETS.wristL[1],
                RIG_BONE_OFFSETS.wristL[2],
              ]}
              rotation={toRadTuple(pose.wristL)}
            >
              <WireframePart
                edgeColor={wristLHl ? wristLHl.color : accentColor}
                edgeOpacity={0.85}
                highlight={wristLHl}
              >
                <torusGeometry args={[0.088, 0.018, 6, 14]} />
              </WireframePart>
              {/* Hand Block */}
              <WireframePart
                position={[
                  RIG_BONE_OFFSETS.handL[0],
                  RIG_BONE_OFFSETS.handL[1],
                  RIG_BONE_OFFSETS.handL[2],
                ]}
                edgeColor={AVATAR_SUBTLE_EDGE}
                edgeOpacity={0.65}
                highlight={wristLHl}
              >
                <boxGeometry args={[0.14, 0.22, 0.08, 2, 2, 1]} />
              </WireframePart>
            </group>
          </group>
        </group>

        {/* RIGHT ARM CHAIN: shoulderR -> elbowR -> wristR -> handR */}
        <group
          position={[
            RIG_BONE_OFFSETS.shoulderR[0],
            RIG_BONE_OFFSETS.shoulderR[1],
            RIG_BONE_OFFSETS.shoulderR[2],
          ]}
          rotation={toRadTuple(pose.shoulderR)}
        >
          <WireframePart
            edgeColor={accentColor}
            edgeOpacity={0.78}
            highlight={deltRHl}
          >
            <icosahedronGeometry args={[0.155, 1]} />
          </WireframePart>
          {/* Upper Arm (Tricep / Bicep) */}
          <WireframePart
            position={[0.04, -0.31, 0]}
            rotation={[0, 0, 0.12]}
            edgeColor={AVATAR_SUBTLE_EDGE}
            edgeOpacity={0.64}
            highlight={upperArmRHl}
          >
            <cylinderGeometry args={[0.125, 0.102, 0.62, 10, 4]} />
          </WireframePart>

          <group
            position={[
              RIG_BONE_OFFSETS.elbowR[0],
              RIG_BONE_OFFSETS.elbowR[1],
              RIG_BONE_OFFSETS.elbowR[2],
            ]}
            rotation={toRadTuple(pose.elbowR)}
          >
            <WireframePart edgeColor={AVATAR_SUBTLE_EDGE} edgeOpacity={0.72}>
              <icosahedronGeometry args={[0.105, 1]} />
            </WireframePart>
            {/* Forearm */}
            <WireframePart
              position={[0, -0.28, 0]}
              edgeColor={AVATAR_SUBTLE_EDGE}
              edgeOpacity={0.58}
              highlight={forearmRHl}
            >
              <cylinderGeometry args={[0.098, 0.076, 0.54, 10, 3]} />
            </WireframePart>

            <group
              position={[
                RIG_BONE_OFFSETS.wristR[0],
                RIG_BONE_OFFSETS.wristR[1],
                RIG_BONE_OFFSETS.wristR[2],
              ]}
              rotation={toRadTuple(pose.wristR)}
            >
              <WireframePart
                edgeColor={wristRHl ? wristRHl.color : accentColor}
                edgeOpacity={0.85}
                highlight={wristRHl}
              >
                <torusGeometry args={[0.088, 0.018, 6, 14]} />
              </WireframePart>
              {/* Hand Block */}
              <WireframePart
                position={[
                  RIG_BONE_OFFSETS.handR[0],
                  RIG_BONE_OFFSETS.handR[1],
                  RIG_BONE_OFFSETS.handR[2],
                ]}
                edgeColor={AVATAR_SUBTLE_EDGE}
                edgeOpacity={0.65}
                highlight={wristRHl}
              >
                <boxGeometry args={[0.14, 0.22, 0.08, 2, 2, 1]} />
              </WireframePart>
            </group>
          </group>
        </group>
      </group>

      {/* LEFT LEG CHAIN: hipL -> kneeL */}
      <group
        position={[
          RIG_BONE_OFFSETS.hipL[0],
          RIG_BONE_OFFSETS.hipL[1],
          RIG_BONE_OFFSETS.hipL[2],
        ]}
        rotation={toRadTuple(pose.hipL)}
      >
        <WireframePart
          position={[0, -0.37, 0]}
          edgeColor={AVATAR_SUBTLE_EDGE}
          edgeOpacity={0.58}
          highlight={quadLHl ?? hipLHl}
        >
          <cylinderGeometry args={[0.17, 0.135, 0.72, 10, 4]} />
        </WireframePart>

        <group
          position={[
            RIG_BONE_OFFSETS.kneeL[0],
            RIG_BONE_OFFSETS.kneeL[1],
            RIG_BONE_OFFSETS.kneeL[2],
          ]}
          rotation={toRadTuple(pose.kneeL)}
        >
          <WireframePart
            edgeColor={AVATAR_SUBTLE_EDGE}
            edgeOpacity={0.68}
            highlight={kneeLHl}
          >
            <icosahedronGeometry args={[0.125, 1]} />
          </WireframePart>
          <WireframePart
            position={[0, -0.34, 0]}
            edgeColor={AVATAR_SUBTLE_EDGE}
            edgeOpacity={0.52}
          >
            <cylinderGeometry args={[0.125, 0.095, 0.66, 10, 3]} />
          </WireframePart>
        </group>
      </group>

      {/* RIGHT LEG CHAIN: hipR -> kneeR */}
      <group
        position={[
          RIG_BONE_OFFSETS.hipR[0],
          RIG_BONE_OFFSETS.hipR[1],
          RIG_BONE_OFFSETS.hipR[2],
        ]}
        rotation={toRadTuple(pose.hipR)}
      >
        <WireframePart
          position={[0, -0.37, 0]}
          edgeColor={AVATAR_SUBTLE_EDGE}
          edgeOpacity={0.58}
          highlight={quadRHl ?? hipRHl}
        >
          <cylinderGeometry args={[0.17, 0.135, 0.72, 10, 4]} />
        </WireframePart>

        <group
          position={[
            RIG_BONE_OFFSETS.kneeR[0],
            RIG_BONE_OFFSETS.kneeR[1],
            RIG_BONE_OFFSETS.kneeR[2],
          ]}
          rotation={toRadTuple(pose.kneeR)}
        >
          <WireframePart
            edgeColor={AVATAR_SUBTLE_EDGE}
            edgeOpacity={0.68}
            highlight={kneeRHl}
          >
            <icosahedronGeometry args={[0.125, 1]} />
          </WireframePart>
          <WireframePart
            position={[0, -0.34, 0]}
            edgeColor={AVATAR_SUBTLE_EDGE}
            edgeOpacity={0.52}
          >
            <cylinderGeometry args={[0.125, 0.095, 0.66, 10, 3]} />
          </WireframePart>
        </group>
      </group>
    </group>
  );
};
