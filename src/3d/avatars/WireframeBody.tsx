import "@react-three/fiber";
import type React from "react";
import type { Stage3DAvatarPosition } from "../../schema/projectSchema";
import {
  AVATAR_ACCENT_EDGE,
  AVATAR_SUBTLE_EDGE,
  WireframePart,
  resolveAvatarTransform,
} from "./wireframeMaterials";

export type WireframeBodyProps = {
  readonly avatarPosition: Stage3DAvatarPosition;
  readonly progress: number;
  readonly accentColor?: string;
};

/**
 * Stylized athletic human torso/mannequin rendered in matte charcoal (`#121316`)
 * with crisp wireframe edges (`#94A3B8` structure + `#E63946` waist/collar accents)
 * designed for lifting belt, apparel, and ergonomic fit/scale demonstrations.
 */
export const WireframeBody: React.FC<WireframeBodyProps> = ({
  avatarPosition,
  progress,
  accentColor = AVATAR_ACCENT_EDGE,
}) => {
  const { position, rotation, scale } = resolveAvatarTransform(
    "wireframe_body",
    avatarPosition,
    progress,
  );

  return (
    <group
      position={[position[0], position[1], position[2]]}
      rotation={[rotation[0], rotation[1], rotation[2]]}
      scale={scale}
    >
      {/* Head (faceted low-poly ovoid) */}
      <WireframePart
        position={[0, 1.56, 0]}
        scale={[0.88, 1.08, 0.94]}
        edgeColor={AVATAR_SUBTLE_EDGE}
        edgeOpacity={0.55}
      >
        <icosahedronGeometry args={[0.25, 1]} />
      </WireframePart>

      {/* Neck */}
      <WireframePart
        position={[0, 1.24, 0]}
        edgeColor={AVATAR_SUBTLE_EDGE}
        edgeOpacity={0.62}
      >
        <cylinderGeometry args={[0.11, 0.135, 0.22, 10, 2]} />
      </WireframePart>

      {/* Collar / Clavicle Accent Ring */}
      <WireframePart
        position={[0, 1.11, 0]}
        rotation={[Math.PI / 2, 0, 0]}
        edgeColor={accentColor}
        edgeOpacity={0.85}
      >
        <torusGeometry args={[0.17, 0.018, 6, 18]} />
      </WireframePart>

      {/* Upper Chest / Broad Athletic Torso */}
      <WireframePart
        position={[0, 0.72, 0]}
        scale={[1.18, 1.0, 0.66]}
        edgeColor={AVATAR_SUBTLE_EDGE}
        edgeOpacity={0.7}
      >
        <cylinderGeometry args={[0.47, 0.34, 0.78, 14, 5]} />
      </WireframePart>

      {/* Mid Core / Tapered Waist */}
      <WireframePart
        position={[0, 0.14, 0]}
        scale={[1.08, 1.0, 0.64]}
        edgeColor={AVATAR_SUBTLE_EDGE}
        edgeOpacity={0.68}
      >
        <cylinderGeometry args={[0.34, 0.31, 0.42, 14, 3]} />
      </WireframePart>

      {/* Highlighted Waist / Fit Reference Belt Band */}
      <WireframePart
        position={[0, -0.02, 0]}
        scale={[1.12, 1.0, 0.68]}
        edgeColor={accentColor}
        edgeOpacity={0.92}
      >
        <cylinderGeometry args={[0.335, 0.335, 0.2, 18, 2]} />
      </WireframePart>

      {/* Pelvis / Hips */}
      <WireframePart
        position={[0, -0.28, 0]}
        scale={[1.12, 1.0, 0.66]}
        edgeColor={AVATAR_SUBTLE_EDGE}
        edgeOpacity={0.65}
      >
        <cylinderGeometry args={[0.32, 0.39, 0.34, 14, 3]} />
      </WireframePart>

      {/* Upper Thighs (Left & Right) */}
      <WireframePart
        position={[-0.22, -0.82, 0]}
        rotation={[0, 0, -0.04]}
        edgeColor={AVATAR_SUBTLE_EDGE}
        edgeOpacity={0.55}
      >
        <cylinderGeometry args={[0.17, 0.135, 0.78, 10, 4]} />
      </WireframePart>
      <WireframePart
        position={[0.22, -0.82, 0]}
        rotation={[0, 0, 0.04]}
        edgeColor={AVATAR_SUBTLE_EDGE}
        edgeOpacity={0.55}
      >
        <cylinderGeometry args={[0.17, 0.135, 0.78, 10, 4]} />
      </WireframePart>

      {/* Left Shoulder + Upper Arm + Forearm */}
      <WireframePart
        position={[-0.64, 0.96, 0]}
        edgeColor={accentColor}
        edgeOpacity={0.78}
      >
        <icosahedronGeometry args={[0.15, 1]} />
      </WireframePart>
      <WireframePart
        position={[-0.75, 0.56, 0.03]}
        rotation={[0.05, 0, -0.16]}
        edgeColor={AVATAR_SUBTLE_EDGE}
        edgeOpacity={0.6}
      >
        <cylinderGeometry args={[0.125, 0.105, 0.66, 10, 3]} />
      </WireframePart>
      <WireframePart
        position={[-0.84, 0.06, 0.14]}
        rotation={[-0.28, 0, -0.08]}
        edgeColor={AVATAR_SUBTLE_EDGE}
        edgeOpacity={0.54}
      >
        <cylinderGeometry args={[0.1, 0.08, 0.56, 10, 3]} />
      </WireframePart>

      {/* Right Shoulder + Upper Arm + Forearm */}
      <WireframePart
        position={[0.64, 0.96, 0]}
        edgeColor={accentColor}
        edgeOpacity={0.78}
      >
        <icosahedronGeometry args={[0.15, 1]} />
      </WireframePart>
      <WireframePart
        position={[0.75, 0.56, 0.03]}
        rotation={[0.05, 0, 0.16]}
        edgeColor={AVATAR_SUBTLE_EDGE}
        edgeOpacity={0.6}
      >
        <cylinderGeometry args={[0.125, 0.105, 0.66, 10, 3]} />
      </WireframePart>
      <WireframePart
        position={[0.84, 0.06, 0.14]}
        rotation={[-0.28, 0, 0.08]}
        edgeColor={AVATAR_SUBTLE_EDGE}
        edgeOpacity={0.54}
      >
        <cylinderGeometry args={[0.1, 0.08, 0.56, 10, 3]} />
      </WireframePart>
    </group>
  );
};
