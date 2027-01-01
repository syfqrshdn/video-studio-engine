import "@react-three/fiber";
import { useThree } from "@react-three/fiber";
import type React from "react";
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { continueRender, delayRender } from "remotion";
import * as THREE from "three";
import { RoomEnvironment } from "three/examples/jsm/environments/RoomEnvironment.js";
import { GLTFLoader, type GLTF } from "three/examples/jsm/loaders/GLTFLoader.js";
import type { Stage3DModelConfig } from "../schema/projectSchema";
import {
  GLB_NORMALIZED_EXTENT,
  computeAutoNormalizeScale,
  computeGlbFrameTransform,
  resolveGlbModelConfig,
} from "./glbMath";

export {
  DEFAULT_GLB_MODEL_CONFIG,
  GLB_NORMALIZED_EXTENT,
  computeAutoNormalizeScale,
  computeExplodeFactor,
  computeGlbFrameTransform,
  resolveGlbModelConfig,
  type GlbFrameTransform,
  type ResolvedGlbModelConfig,
} from "./glbMath";

export type GlbProductModelProps = {
  readonly url: string;
  /** Normalized slide progress in [0, 1] driven deterministically by Remotion useCurrentFrame() */
  readonly progress: number;
  readonly config?: Stage3DModelConfig;
};

type ExplodePartRecord = {
  readonly mesh: THREE.Mesh;
  readonly basePosition: THREE.Vector3;
  /** Outward direction in the mesh parent's local coordinate space (scaled for normalized world units) */
  readonly explodeVectorLocal: THREE.Vector3;
};

type PreparedGlbAsset = {
  readonly scene: THREE.Group;
  readonly centerOffset: THREE.Vector3;
  readonly normScale: number;
  readonly parts: readonly ExplodePartRecord[];
  readonly materials: readonly THREE.Material[];
};

function disposeMaterialAndTextures(material: THREE.Material): void {
  const matRecord = material as unknown as Record<string, unknown>;
  for (const value of Object.values(matRecord)) {
    if (value instanceof THREE.Texture) {
      value.dispose();
    }
  }
  material.dispose();
}

function disposeObject3DTree(root: THREE.Object3D): void {
  const disposedMaterials = new Set<THREE.Material>();
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (obj.geometry) {
      obj.geometry.dispose();
    }
    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (mat && !disposedMaterials.has(mat)) {
        disposedMaterials.add(mat);
        disposeMaterialAndTextures(mat);
      }
    }
  });
}

function prepareLoadedGlb(gltf: GLTF): PreparedGlbAsset {
  const root = gltf.scene;
  root.updateMatrixWorld(true);

  const rootBox = new THREE.Box3().setFromObject(root);
  const rootSize = new THREE.Vector3();
  const rootCenter = new THREE.Vector3();
  rootBox.getSize(rootSize);
  rootBox.getCenter(rootCenter);

  const normScale = computeAutoNormalizeScale(
    rootSize.x,
    rootSize.y,
    rootSize.z,
    GLB_NORMALIZED_EXTENT,
  );
  const centerOffset = rootCenter.clone().negate();

  const parts: ExplodePartRecord[] = [];
  const uniqueMaterials = new Set<THREE.Material>();
  const meshBox = new THREE.Box3();
  const meshCenter = new THREE.Vector3();
  const parentWorldQuat = new THREE.Quaternion();
  const parentWorldScale = new THREE.Vector3();
  const invParentQuat = new THREE.Quaternion();

  let meshIdx = 0;
  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;

    const mats = Array.isArray(obj.material) ? obj.material : [obj.material];
    for (const mat of mats) {
      if (mat) {
        uniqueMaterials.add(mat);
      }
    }

    meshBox.setFromObject(obj);
    meshBox.getCenter(meshCenter);

    const worldDir = meshCenter.clone().sub(rootCenter);
    if (worldDir.lengthSq() < 1e-6) {
      // Deterministic golden-angle fallback direction for concentric meshes
      const angle = meshIdx * 2.399963229728653;
      const yBias = ((meshIdx % 3) - 1) * 0.45;
      worldDir.set(Math.cos(angle), yBias, Math.sin(angle));
    }
    worldDir.normalize();

    const explodeVectorLocal = worldDir.clone();
    if (obj.parent) {
      obj.parent.getWorldQuaternion(parentWorldQuat);
      obj.parent.getWorldScale(parentWorldScale);
      invParentQuat.copy(parentWorldQuat).invert();
      explodeVectorLocal.applyQuaternion(invParentQuat);
      const sx = Math.abs(parentWorldScale.x) > 1e-5 ? parentWorldScale.x : 1;
      const sy = Math.abs(parentWorldScale.y) > 1e-5 ? parentWorldScale.y : 1;
      const sz = Math.abs(parentWorldScale.z) > 1e-5 ? parentWorldScale.z : 1;
      // Convert from normalized world units back into parent-local displacement units
      explodeVectorLocal.set(
        explodeVectorLocal.x / (normScale * sx),
        explodeVectorLocal.y / (normScale * sy),
        explodeVectorLocal.z / (normScale * sz),
      );
    } else {
      explodeVectorLocal.divideScalar(normScale);
    }

    parts.push({
      mesh: obj,
      basePosition: obj.position.clone(),
      explodeVectorLocal,
    });
    meshIdx += 1;
  });

  return {
    scene: root,
    centerOffset,
    normScale,
    parts,
    materials: Array.from(uniqueMaterials),
  };
}

/**
 * Loads and renders a `.glb` 3D product model inside Remotion's `@remotion/three`
 * `<ThreeCanvas>` with:
 *   - `delayRender` / `continueRender` synchronization so headless frames never race load
 *   - `RoomEnvironment` PMREM studio reflection map for clean metallic & anodized highlights
 *   - Auto-centering and normalization to ~1.95 world units + optional `Stage3DModelConfig` overrides
 *   - Deterministic per-frame turntable rotation, subtle float, and mesh-part explode animation
 *   - Complete disposal of geometries, materials, textures, and PMREM environment on unmount
 */
export const GlbProductModel: React.FC<GlbProductModelProps> = ({
  url,
  progress,
  config,
}) => {
  const { gl, scene, invalidate } = useThree();
  const [asset, setAsset] = useState<PreparedGlbAsset | null>(null);
  const rootGroupRef = useRef<THREE.Group>(null);

  const resolvedCfg = useMemo(() => resolveGlbModelConfig(config), [config]);
  const frameTransform = useMemo(
    () => computeGlbFrameTransform(progress, config),
    [progress, config],
  );

  // Attach RoomEnvironment PMREM studio reflection map for crisp metallic reflections
  useEffect(() => {
    const previousEnvironment = scene.environment;
    const pmremGenerator = new THREE.PMREMGenerator(gl);
    pmremGenerator.compileEquirectangularShader();
    const roomEnv = new RoomEnvironment();
    const envTarget = pmremGenerator.fromScene(roomEnv, 0.04);

    scene.environment = envTarget.texture;
    invalidate();

    return () => {
      if (scene.environment === envTarget.texture) {
        scene.environment = previousEnvironment;
      }
      envTarget.dispose();
      roomEnv.dispose();
      pmremGenerator.dispose();
    };
  }, [gl, scene, invalidate]);

  // Load .glb via Three.js GLTFLoader under Remotion delayRender / continueRender
  useEffect(() => {
    if (!url) {
      setAsset(null);
      return;
    }

    const handle = delayRender(`Loading Stage3D GLB model: ${url}`);
    let settled = false;
    let disposed = false;
    let loadedRoot: THREE.Object3D | null = null;

    const finish = () => {
      if (!settled) {
        settled = true;
        continueRender(handle);
      }
    };

    const loader = new GLTFLoader();
    loader.setCrossOrigin("anonymous");
    loader.load(
      url,
      (gltf) => {
        if (disposed) {
          disposeObject3DTree(gltf.scene);
          finish();
          return;
        }
        loadedRoot = gltf.scene;
        const prepared = prepareLoadedGlb(gltf);
        setAsset(prepared);
        invalidate();
        finish();
      },
      undefined,
      (err) => {
        console.error(`Failed to load GLB model '${url}':`, err);
        if (!disposed) {
          setAsset(null);
        }
        finish();
      },
    );

    return () => {
      disposed = true;
      finish();
      if (loadedRoot) {
        disposeObject3DTree(loadedRoot);
        loadedRoot = null;
      }
    };
  }, [url, invalidate]);

  // Apply studio environment reflection intensity to loaded PBR materials
  useLayoutEffect(() => {
    if (!asset) return;
    for (const mat of asset.materials) {
      if (
        mat instanceof THREE.MeshStandardMaterial ||
        mat instanceof THREE.MeshPhysicalMaterial
      ) {
        mat.envMapIntensity = resolvedCfg.env_intensity;
        mat.needsUpdate = true;
      }
    }
    invalidate();
  }, [asset, resolvedCfg.env_intensity, invalidate]);

  // Apply deterministic per-frame mesh-part explode offsets from progress (0..1)
  useLayoutEffect(() => {
    if (!asset) return;
    const explodeDist = frameTransform.explodeOffset;
    for (const part of asset.parts) {
      part.mesh.position.set(
        part.basePosition.x + part.explodeVectorLocal.x * explodeDist,
        part.basePosition.y + part.explodeVectorLocal.y * explodeDist,
        part.basePosition.z + part.explodeVectorLocal.z * explodeDist,
      );
    }
    if (rootGroupRef.current) {
      rootGroupRef.current.updateMatrixWorld(true);
    }
    invalidate();
  }, [
    asset,
    frameTransform.explodeOffset,
    frameTransform.position[0],
    frameTransform.position[1],
    frameTransform.position[2],
    frameTransform.rotationRad[0],
    frameTransform.rotationRad[1],
    frameTransform.rotationRad[2],
    frameTransform.scale,
    invalidate,
  ]);

  if (!asset) {
    return null;
  }

  return (
    <group
      ref={rootGroupRef}
      position={frameTransform.position}
      rotation={frameTransform.rotationRad}
      scale={frameTransform.scale}
    >
      <group scale={asset.normScale}>
        <group
          position={[
            asset.centerOffset.x,
            asset.centerOffset.y,
            asset.centerOffset.z,
          ]}
        >
          <primitive object={asset.scene} />
        </group>
      </group>
    </group>
  );
};
