import "@react-three/fiber";
import type React from "react";
import type { Stage3DAvatarPosition } from "../../schema/projectSchema";
import {
  AVATAR_ACCENT_EDGE,
  AVATAR_SUBTLE_EDGE,
  WireframePart,
  resolveAvatarTransform,
} from "./wireframeMaterials";

export type WireframeHandProps = {
  readonly avatarPosition: Stage3DAvatarPosition;
  readonly progress: number;
  readonly accentColor?: string;
};

type FingerSpec = {
  readonly name: string;
  readonly x: number;
  readonly y: number;
  readonly splayZ: number;
  readonly lengthScale: number;
  readonly curl: number;
};

const FINGERS: readonly FingerSpec[] = [
  { name: "index", x: -0.34, y: 0.48, splayZ: 0.12, lengthScale: 0.96, curl: 0.36 },
  { name: "middle", x: -0.11, y: 0.52, splayZ: 0.03, lengthScale: 1.06, curl: 0.32 },
  { name: "ring", x: 0.12, y: 0.49, splayZ: -0.05, lengthScale: 0.98, curl: 0.38 },
  { name: "pinky", x: 0.33, y: 0.42, splayZ: -0.14, lengthScale: 0.8, curl: 0.44 },
];

/**
 * Stylized articulated human hand pose rendered in matte charcoal (`#121316`)
 * with glowing wireframe edges (`#E63946` / `#94A3B8`) to cradle or stage
 * smaller accessories, hardware components, and handheld products.
 */
export const WireframeHand: React.FC<WireframeHandProps> = ({
  avatarPosition,
  progress,
  accentColor = AVATAR_ACCENT_EDGE,
}) => {
  const { position, rotation, scale } = resolveAvatarTransform(
    "wireframe_hand",
    avatarPosition,
    progress,
  );
  const holdingCurlBoost = avatarPosition === "holding" ? 0.18 : 0;

  return (
    <group
      position={[position[0], position[1], position[2]]}
      rotation={[rotation[0], rotation[1], rotation[2]]}
      scale={scale}
    >
      {/* Lower Forearm / Wrist Stem */}
      <WireframePart
        position={[0, -0.78, -0.08]}
        rotation={[0.08, 0, 0]}
        edgeColor={AVATAR_SUBTLE_EDGE}
        edgeOpacity={0.58}
      >
        <cylinderGeometry args={[0.28, 0.34, 0.9, 12, 4]} />
      </WireframePart>

      {/* Glowing Wrist Cuff Accent Ring */}
      <WireframePart
        position={[0, -0.34, -0.03]}
        rotation={[Math.PI / 2 + 0.08, 0, 0]}
        edgeColor={accentColor}
        edgeOpacity={0.9}
      >
        <torusGeometry args={[0.31, 0.024, 6, 20]} />
      </WireframePart>

      {/* Sculpted Palm Core */}
      <WireframePart
        position={[0, 0.1, 0]}
        edgeColor={AVATAR_SUBTLE_EDGE}
        edgeOpacity={0.72}
      >
        <boxGeometry args={[0.92, 0.86, 0.24, 4, 4, 2]} />
      </WireframePart>

      {/* Four Articulated Fingers (Proximal -> Middle -> Distal Phalanges) */}
      {FINGERS.map((f) => {
        const baseCurl = f.curl + holdingCurlBoost;
        const proxLen = 0.36 * f.lengthScale;
        const midLen = 0.28 * f.lengthScale;
        const distLen = 0.22 * f.lengthScale;

        return (
          <group
            key={f.name}
            position={[f.x, f.y, 0.02]}
            rotation={[baseCurl, 0, f.splayZ]}
          >
            {/* Knuckle Joint */}
            <WireframePart edgeColor={accentColor} edgeOpacity={0.8}>
              <icosahedronGeometry args={[0.085, 0]} />
            </WireframePart>

            {/* Proximal Phalanx */}
            <WireframePart
              position={[0, proxLen / 2, 0]}
              edgeColor={AVATAR_SUBTLE_EDGE}
              edgeOpacity={0.7}
            >
              <cylinderGeometry args={[0.068, 0.078, proxLen, 8, 2]} />
            </WireframePart>

            {/* Middle Phalanx */}
            <group position={[0, proxLen, 0]} rotation={[baseCurl * 0.85, 0, 0]}>
              <WireframePart edgeColor={AVATAR_SUBTLE_EDGE} edgeOpacity={0.65}>
                <icosahedronGeometry args={[0.068, 0]} />
              </WireframePart>
              <WireframePart
                position={[0, midLen / 2, 0]}
                edgeColor={AVATAR_SUBTLE_EDGE}
                edgeOpacity={0.68}
              >
                <cylinderGeometry args={[0.058, 0.066, midLen, 8, 2]} />
              </WireframePart>

              {/* Distal Phalanx / Fingertip */}
              <group position={[0, midLen, 0]} rotation={[baseCurl * 0.7, 0, 0]}>
                <WireframePart
                  position={[0, distLen / 2, 0]}
                  edgeColor={accentColor}
                  edgeOpacity={0.78}
                >
                  <cylinderGeometry args={[0.044, 0.056, distLen, 8, 2]} />
                </WireframePart>
              </group>
            </group>
          </group>
        );
      })}

      {/* Opposed Articulated Thumb */}
      <group
        position={[-0.48, -0.04, 0.08]}
        rotation={[0.28 + holdingCurlBoost * 0.7, 0.42, 0.62]}
      >
        <WireframePart edgeColor={accentColor} edgeOpacity={0.82}>
          <icosahedronGeometry args={[0.095, 0]} />
        </WireframePart>
        <WireframePart
          position={[0, 0.18, 0]}
          edgeColor={AVATAR_SUBTLE_EDGE}
          edgeOpacity={0.7}
        >
          <cylinderGeometry args={[0.075, 0.088, 0.34, 8, 2]} />
        </WireframePart>
        <group position={[0, 0.34, 0]} rotation={[0.38 + holdingCurlBoost * 0.6, 0, -0.18]}>
          <WireframePart
            position={[0, 0.14, 0]}
            edgeColor={accentColor}
            edgeOpacity={0.8}
          >
            <cylinderGeometry args={[0.058, 0.072, 0.28, 8, 2]} />
          </WireframePart>
        </group>
      </group>
    </group>
  );
};
