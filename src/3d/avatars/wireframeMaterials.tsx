import "@react-three/fiber";
import type React from "react";
import {
  AVATAR_ACCENT_EDGE,
  AVATAR_CHARCOAL,
  AVATAR_SUBTLE_EDGE,
  resolveAvatarTransform,
  type AvatarTransform,
} from "./avatarTransform";

export {
  AVATAR_ACCENT_EDGE,
  AVATAR_CHARCOAL,
  AVATAR_SUBTLE_EDGE,
  resolveAvatarTransform,
  type AvatarTransform,
};

export type WireframePartProps = {
  readonly position?: [number, number, number];
  readonly rotation?: [number, number, number];
  readonly scale?: [number, number, number] | number;
  readonly edgeColor?: string;
  readonly edgeOpacity?: number;
  readonly children: React.ReactNode;
};

/**
 * Renders a matte charcoal core mesh layered cleanly with a glowing architectural
 * wireframe shell (using polygonOffset so edges stay sharp with zero z-fighting).
 */
export const WireframePart: React.FC<WireframePartProps> = ({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  edgeColor = AVATAR_SUBTLE_EDGE,
  edgeOpacity = 0.72,
  children,
}) => {
  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh>
        {children}
        <meshStandardMaterial
          color={AVATAR_CHARCOAL}
          roughness={0.82}
          metalness={0.22}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
      </mesh>
      <mesh scale={1.004}>
        {children}
        <meshBasicMaterial
          color={edgeColor}
          wireframe
          transparent
          opacity={edgeOpacity}
        />
      </mesh>
    </group>
  );
};
