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
  computeWeightedCenter3D,
  resolveGlbModelConfig,
  type WeightedPoint3D,
} from "./glbMath";

export {
  COMMERCIAL_STUDIO_BACKDROP_GRADIENT,
  COMMERCIAL_STUDIO_BG_INNER,
  COMMERCIAL_STUDIO_BG_OUTER,
  DEFAULT_GLB_MODEL_CONFIG,
  GLB_NORMALIZED_EXTENT,
  computeAutoNormalizeScale,
  computeExplodeFactor,
  computeGlbFrameTransform,
  computeMacroZoomMultiplier,
  computeStudioSpecularSweep,
  computeWeightedCenter3D,
  resolveGlbModelConfig,
  type GlbFrameTransform,
  type ResolvedGlbModelConfig,
  type SpecularSweepLightState,
  type WeightedPoint3D,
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
  readonly boundingBoxCenterOffset: THREE.Vector3;
  readonly massCenterOffset: THREE.Vector3;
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

/**
 * Augments Three.js `RoomEnvironment` with commercial overhead + side strip softbox
 * reflection panels so metallic D-rings, matte black neoprene, and leather edges
 * pick up crisp Atlas-style studio highlights.
 */
function buildCommercialSoftboxEnvironment(): {
  readonly envScene: RoomEnvironment;
  readonly disposeExtra: () => void;
} {
  const envScene = new RoomEnvironment();
  const extraGeometries: THREE.BufferGeometry[] = [];
  const extraMaterials: THREE.Material[] = [];

  const addSoftbox = (
    width: number,
    height: number,
    pos: [number, number, number],
    lookAt: [number, number, number],
    colorHex: number,
    intensityScale: number,
  ) => {
    const geom = new THREE.PlaneGeometry(width, height);
    const col = new THREE.Color(colorHex).multiplyScalar(intensityScale);
    const mat = new THREE.MeshBasicMaterial({
      color: col,
      side: THREE.DoubleSide,
    });
    const panel = new THREE.Mesh(geom, mat);
    panel.position.set(pos[0], pos[1], pos[2]);
    panel.lookAt(lookAt[0], lookAt[1], lookAt[2]);
    envScene.add(panel);
    extraGeometries.push(geom);
    extraMaterials.push(mat);
  };

  // Large overhead commercial key softbox
  addSoftbox(7.5, 5.0, [0, 7.2, 1.4], [0, 0, 0], 0xffffff, 2.4);
  // Crisp left/right vertical strip softboxes for metallic edge reflections
  addSoftbox(2.2, 6.8, [-6.5, 1.8, 2.2], [0, 0, 0], 0xe8f1ff, 2.1);
  addSoftbox(2.2, 6.8, [6.5, 2.1, 2.0], [0, 0, 0], 0xfff8ef, 2.2);
  // Cool rim-reflection card behind subject to separate matte black silhouettes
  addSoftbox(6.0, 3.8, [0, 3.2, -6.8], [0, 0, 0], 0xdbeafe, 2.5);

  return {
    envScene,
    disposeExtra: () => {
      for (const g of extraGeometries) g.dispose();
      for (const m of extraMaterials) m.dispose();
      envScene.dispose();
    },
  };
}

/**
 * Computes surface-area-weighted geometry center of mass in world space so asymmetrical
 * products (like straps extending to one side) keep their bulky hero mass dead-center.
 */
function computeGeometryMassCenter(
  root: THREE.Object3D,
  fallbackCenter: THREE.Vector3,
): THREE.Vector3 {
  const samples: WeightedPoint3D[] = [];
  const a = new THREE.Vector3();
  const b = new THREE.Vector3();
  const c = new THREE.Vector3();
  const ab = new THREE.Vector3();
  const ac = new THREE.Vector3();
  const cross = new THREE.Vector3();

  root.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh) || !obj.geometry) return;
    const posAttr = obj.geometry.getAttribute("position");
    if (!posAttr || posAttr.count < 3) return;

    const indexAttr = obj.geometry.getIndex();
    const triCount = indexAttr
      ? Math.floor(indexAttr.count / 3)
      : Math.floor(posAttr.count / 3);
    if (triCount <= 0) return;

    // Deterministic stride keeps load time < 2ms even on dense 100k+ triangle CAD exports
    const stride = Math.max(1, Math.floor(triCount / 2500));
    let meshSumX = 0;
    let meshSumY = 0;
    let meshSumZ = 0;
    let meshWeight = 0;

    for (let t = 0; t < triCount; t += stride) {
      const i0 = indexAttr ? indexAttr.getX(t * 3) : t * 3;
      const i1 = indexAttr ? indexAttr.getX(t * 3 + 1) : t * 3 + 1;
      const i2 = indexAttr ? indexAttr.getX(t * 3 + 2) : t * 3 + 2;

      a.fromBufferAttribute(posAttr, i0).applyMatrix4(obj.matrixWorld);
      b.fromBufferAttribute(posAttr, i1).applyMatrix4(obj.matrixWorld);
      c.fromBufferAttribute(posAttr, i2).applyMatrix4(obj.matrixWorld);

      ab.subVectors(b, a);
      ac.subVectors(c, a);
      const area = cross.crossVectors(ab, ac).length() * 0.5;
      if (!Number.isFinite(area) || area <= 1e-10) continue;

      const weight = area * stride;
      meshSumX += ((a.x + b.x + c.x) / 3) * weight;
      meshSumY += ((a.y + b.y + c.y) / 3) * weight;
      meshSumZ += ((a.z + b.z + c.z) / 3) * weight;
      meshWeight += weight;
    }

    if (meshWeight > 1e-10) {
      samples.push({
        x: meshSumX / meshWeight,
        y: meshSumY / meshWeight,
        z: meshSumZ / meshWeight,
        weight: meshWeight,
      });
    }
  });

  const [mx, my, mz] = computeWeightedCenter3D(samples, [
    fallbackCenter.x,
    fallbackCenter.y,
    fallbackCenter.z,
  ]);
  return new THREE.Vector3(mx, my, mz);
}

function prepareLoadedGlb(gltf: GLTF): PreparedGlbAsset {
  const root = gltf.scene;
  root.updateMatrixWorld(true);

  const rootBox = new THREE.Box3().setFromObject(root);
  const rootSize = new THREE.Vector3();
  const rootCenter = new THREE.Vector3();
  rootBox.getSize(rootSize);
  rootBox.getCenter(rootCenter);

  const massCenter = computeGeometryMassCenter(root, rootCenter);
  const normScale = computeAutoNormalizeScale(
    rootSize.x,
    rootSize.y,
    rootSize.z,
    GLB_NORMALIZED_EXTENT,
  );
  const boundingBoxCenterOffset = rootCenter.clone().negate();
  const massCenterOffset = massCenter.clone().negate();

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

    const worldDir = meshCenter.clone().sub(massCenter);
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
    boundingBoxCenterOffset,
    massCenterOffset,
    normScale,
    parts,
    materials: Array.from(uniqueMaterials),
  };
}

/**
 * Loads and renders a `.glb` 3D product model inside Remotion's `@remotion/three`
 * `<ThreeCanvas>` with:
 *   - `delayRender` / `continueRender` synchronization so headless frames never race load
 *   - Commercial softbox-augmented `RoomEnvironment` PMREM studio reflection map
 *   - Center-of-mass framing (default `"center_mass"`, or `"bounding_box"`) + `focus_offset`
 *     so asymmetrical products stay dead-center in the 9:16 safe zone
 *   - Auto-normalization to ~1.95 world units + optional `macro_zoom`, turntable, float & explode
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

  // Attach commercial softbox PMREM studio reflection map for crisp metallic & matte highlights
  useEffect(() => {
    const previousEnvironment = scene.environment;
    const pmremGenerator = new THREE.PMREMGenerator(gl);
    pmremGenerator.compileEquirectangularShader();
    const { envScene, disposeExtra } = buildCommercialSoftboxEnvironment();
    const envTarget = pmremGenerator.fromScene(envScene, 0.03);

    scene.environment = envTarget.texture;
    invalidate();

    return () => {
      if (scene.environment === envTarget.texture) {
        scene.environment = previousEnvironment;
      }
      envTarget.dispose();
      disposeExtra();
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
    resolvedCfg.framing_mode,
    invalidate,
  ]);

  if (!asset) {
    return null;
  }

  const activeCenterOffset =
    resolvedCfg.framing_mode === "bounding_box"
      ? asset.boundingBoxCenterOffset
      : asset.massCenterOffset;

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
            activeCenterOffset.x,
            activeCenterOffset.y,
            activeCenterOffset.z,
          ]}
        >
          <primitive object={asset.scene} />
        </group>
      </group>
    </group>
  );
};
