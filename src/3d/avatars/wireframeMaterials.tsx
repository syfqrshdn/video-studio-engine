import "@react-three/fiber";
import type React from "react";
import type { ResolvedHighlight } from "../rigKinematics";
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
  readonly highlight?: ResolvedHighlight;
  readonly children: React.ReactNode;
};

/**
 * Renders a matte charcoal core mesh layered cleanly with a glowing architectural
 * wireframe shell (using polygonOffset so edges stay sharp with zero z-fighting).
 * When `highlight` is set (e.g. strain `#E63946` or aligned `#22C55E`), adds an
 * emissive core tint and boosted glowing wireframe edge aura.
 */
export const WireframePart: React.FC<WireframePartProps> = ({
  position = [0, 0, 0],
  rotation = [0, 0, 0],
  scale = 1,
  edgeColor = AVATAR_SUBTLE_EDGE,
  edgeOpacity = 0.72,
  highlight,
  children,
}) => {
  const effectiveEdgeColor = highlight ? highlight.color : edgeColor;
  const effectiveEdgeOpacity = highlight
    ? Math.min(1, 0.92 * highlight.intensity)
    : edgeOpacity;

  return (
    <group position={position} rotation={rotation} scale={scale}>
      <mesh>
        {children}
        <meshStandardMaterial
          color={AVATAR_CHARCOAL}
          emissive={highlight ? highlight.color : "#000000"}
          emissiveIntensity={highlight ? 0.34 * highlight.intensity : 0}
          roughness={0.8}
          metalness={0.22}
          polygonOffset
          polygonOffsetFactor={1}
          polygonOffsetUnits={1}
        />
      </mesh>
      <mesh scale={highlight ? 1.012 : 1.004}>
        {children}
        <meshBasicMaterial
          color={effectiveEdgeColor}
          wireframe
          transparent
          opacity={effectiveEdgeOpacity}
        />
      </mesh>
    </group>
  );
};
