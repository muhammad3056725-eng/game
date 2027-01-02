import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { MeshoptDecoder } from 'three/addons/libs/meshopt_decoder.module.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BaseVehicleSpec } from './VehicleConfig';

/**
 * Licensed GLB vehicle model cached once in memory:
 * - apex-valkyrie.glb: KhronosGroup/glTF-Sample-Assets CarConcept.glb — CC BY 4.0
 *   (© 2024 Darmstadt Graphics Group GmbH / Eric Chadwick; derived from CC0 concept car by Unity Fan).
 *   Emblem/logo/license-plate meshes are hidden at load time.
 */
export const DEFAULT_GLB_MODEL_URL = 'assets/models/apex-valkyrie.glb';

export interface LoadedGltfWheel {
  steerPivot: THREE.Group;
  spinPivot: THREE.Group;
  isFront: boolean;
  side: number;
  restY: number;
}

export interface LoadedGltfCar {
  root: THREE.Group;
  paintMaterials: Array<THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial>;
  rimMaterials: THREE.MeshStandardMaterial[];
  glassMaterials: Array<THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial>;
  headlightMaterials: THREE.MeshStandardMaterial[];
  taillightMaterials: THREE.MeshStandardMaterial[];
  wheels: LoadedGltfWheel[];
  steeringWheel: THREE.Object3D | null;
  interiorNodes: THREE.Object3D[];
  exhaustPositions: THREE.Vector3[];
  driverEyeLocal: THREE.Vector3;
  dashCamLocal: THREE.Vector3;
}

const gltfCache = new Map<string, Promise<THREE.Group>>();
const loader = new GLTFLoader();
loader.setMeshoptDecoder(MeshoptDecoder);

export type VehicleLodLevel = 'lod0' | 'lod1' | 'lod2';

/**
 * Resolves the GLB asset path for a given LOD level.
 * Falls back to the primary LOD0 asset URL when unknown.
 */
export function resolveVehicleLodUrl(baseUrl: string, lod: VehicleLodLevel): string {
  if (lod === 'lod0') return baseUrl;
  return baseUrl.replace(/\.glb(\?.*)?$/i, `-${lod}.glb$1`);
}

function loadRawGltf(url: string): Promise<THREE.Group> {
  let cached = gltfCache.get(url);
  if (!cached) {
    cached = new Promise<THREE.Group>((resolve, reject) => {
      loader.load(
        url,
        (gltf) => resolve(gltf.scene),
        undefined,
        (err) => {
          gltfCache.delete(url);
          reject(err);
        }
      );
    });
    gltfCache.set(url, cached);
  }
  return cached;
}

function getMeshWorldCenter(obj: THREE.Object3D): THREE.Vector3 {
  const box = new THREE.Box3().setFromObject(obj);
  const center = new THREE.Vector3();
  box.getCenter(center);
  return center;
}

function isDescendantOfAny(obj: THREE.Object3D, set: Set<THREE.Object3D>): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur) {
    if (set.has(cur)) return true;
    cur = cur.parent;
  }
  return false;
}

function isVisibleChain(obj: THREE.Object3D, stopAt: THREE.Object3D): boolean {
  let cur: THREE.Object3D | null = obj;
  while (cur && cur !== stopAt) {
    if (!cur.visible) return false;
    cur = cur.parent;
  }
  return true;
}

/**
 * Merges static opaque meshes on a cloned GLB that share the exact same material instance,
 * reducing per-car draw calls significantly while keeping wheels, steering wheel, glass,
 * and controllable lights separate.
 */
function mergeStaticCarMeshes(
  modelHolder: THREE.Group,
  excludedNodes: Set<THREE.Object3D>,
  excludedMats: Set<THREE.Material>,
  castShadow: boolean,
  receiveShadow: boolean
): void {
  modelHolder.updateMatrixWorld(true);
  const invHolder = new THREE.Matrix4().copy(modelHolder.matrixWorld).invert();
  const buckets = new Map<
    THREE.Material,
    Array<{ mesh: THREE.Mesh; geo: THREE.BufferGeometry }>
  >();

  modelHolder.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    if (!isVisibleChain(obj, modelHolder)) return;
    if (isDescendantOfAny(obj, excludedNodes)) return;
    if (Array.isArray(obj.material)) return;
    const mat = obj.material;
    if (!mat || excludedMats.has(mat)) return;

    const srcGeo = obj.geometry;
    if (!srcGeo || !srcGeo.attributes.position) return;

    let geo = srcGeo.index ? srcGeo.toNonIndexed() : srcGeo.clone();
    if (!geo.attributes.normal) {
      geo.computeVertexNormals();
    }
    const relMat = new THREE.Matrix4().multiplyMatrices(invHolder, obj.matrixWorld);
    geo.applyMatrix4(relMat);

    // Normalize to core attributes so geometries from the same material merge reliably
    const keepAttrs = new Set(['position', 'normal', 'uv']);
    for (const key of Object.keys(geo.attributes)) {
      if (!keepAttrs.has(key)) {
        geo.deleteAttribute(key);
      }
    }

    let list = buckets.get(mat);
    if (!list) {
      list = [];
      buckets.set(mat, list);
    }
    list.push({ mesh: obj, geo });
  });

  for (const [mat, items] of buckets.entries()) {
    if (items.length < 2) {
      for (const it of items) it.geo.dispose();
      continue;
    }
    const allHaveUv = items.every((it) => Boolean(it.geo.attributes.uv));
    if (!allHaveUv) {
      for (const it of items) {
        if (it.geo.attributes.uv) it.geo.deleteAttribute('uv');
      }
    }
    let merged: THREE.BufferGeometry | null = null;
    try {
      merged = mergeGeometries(
        items.map((it) => it.geo),
        false
      );
    } catch {
      merged = null;
    }
    for (const it of items) it.geo.dispose();
    if (!merged) continue;

    const mergedMesh = new THREE.Mesh(merged, mat);
    mergedMesh.castShadow = castShadow;
    mergedMesh.receiveShadow = receiveShadow;
    mergedMesh.userData.ownedGeometry = true;
    modelHolder.add(mergedMesh);

    for (const it of items) {
      it.mesh.visible = false;
      if (it.mesh.parent) it.mesh.parent.remove(it.mesh);
    }
  }
}

function classifyWheelNode(nm: string): { isFront: boolean; side: number; isGrouped: boolean } | null {
  if (nm === 'WheelFrontL' || /_FrontLeftWheel$/i.test(nm)) {
    return { isFront: true, side: 1, isGrouped: false };
  }
  if (nm === 'WheelFrontR' || /_FrontRightWheel$/i.test(nm)) {
    return { isFront: true, side: -1, isGrouped: false };
  }
  if (nm === 'WheelRearL') {
    return { isFront: false, side: 1, isGrouped: false };
  }
  if (nm === 'WheelRearR') {
    return { isFront: false, side: -1, isGrouped: false };
  }
  if (/BackWheels$/i.test(nm)) {
    return { isFront: false, side: 0, isGrouped: true };
  }
  if (/FrontWheels$/i.test(nm)) {
    return { isFront: false, side: 0, isGrouped: true };
  }
  return null;
}

/**
 * Loads a licensed GLB vehicle model (no real brand logos), hides emblem/plate meshes,
 * aligns orientation (+Y up, +Z forward), scales proportionally to the spec's dimensions,
 * separates paint, glass, headlights, taillights, rims, steering wheel, and wheel pivots,
 * and merges static opaque body meshes per material to minimize draw calls.
 */
export async function instantiateGltfCar(
  url: string,
  spec: BaseVehicleSpec,
  initialPaintHex: string,
  initialRimHex: string,
  castShadow: boolean,
  isHero = true
): Promise<LoadedGltfCar> {
  const template = await loadRawGltf(url);
  const clone = template.clone(true);

  const root = new THREE.Group();
  const modelHolder = new THREE.Group();
  modelHolder.add(clone);
  root.add(modelHolder);

  const isPoliceModel = /cop\.glb$/i.test(url) || spec.silhouette === 'police';
  const isSingleColorUtility = /ambulance\.glb|bus\.glb/i.test(url);

  const paintMaterials: Array<THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial> = [];
  const rimMaterials: THREE.MeshStandardMaterial[] = [];
  const glassMaterials: Array<THREE.MeshPhysicalMaterial | THREE.MeshStandardMaterial> = [];
  const headlightMaterials: THREE.MeshStandardMaterial[] = [];
  const taillightMaterials: THREE.MeshStandardMaterial[] = [];
  const matCloneMap = new Map<string, THREE.Material>();

  const wheelNodes: Array<{
    name: string;
    node: THREE.Object3D;
    isFront: boolean;
    side: number;
    isGrouped: boolean;
  }> = [];
  let steeringWheel: THREE.Object3D | null = null;

  const interiorNodes: THREE.Object3D[] = [];

  clone.traverse((obj) => {
    const nm = obj.name || '';

    // Hide logos, emblems, license plates, and ultra-high-poly micro-clutter (24k-tri wipers / underhood)
    if (/emblem|logo|license|badge|khronos|windshieldwipers|hoodinterior/i.test(nm)) {
      obj.visible = false;
      return;
    }

    // Track interior meshes so they only render in cockpit/dash views (saves ~25k tris outside!)
    if (/^Interior/i.test(nm) && nm !== 'InteriorSteeringCylinder') {
      if (!isHero) {
        obj.visible = false;
        return;
      }
      obj.visible = false;
      interiorNodes.push(obj);
    }

    const wClass = classifyWheelNode(nm);
    if (wClass) {
      wheelNodes.push({ name: nm, node: obj, ...wClass });
    }

    if (nm === 'InteriorSteeringCylinder') {
      steeringWheel = obj;
    }

    if (obj instanceof THREE.Mesh) {
      // High-poly GLB shadow pass uses a fast 12-triangle underbody proxy instead of 213k tris!
      obj.castShadow = false;
      obj.receiveShadow = isHero;

      const origMat = obj.material;
      if (origMat && !Array.isArray(origMat)) {
        let cloned = matCloneMap.get(origMat.uuid);
        if (!cloned) {
          const mn = (origMat.name || '').trim();
          const isPaintMat =
            /paint\s*1/i.test(mn) ||
            (!isPoliceModel &&
              (/^(orange|darkorange|blue|lightblue|white|yellow)$/i.test(mn) ||
                (isSingleColorUtility && /^material$/i.test(mn))));

          if (isPaintMat) {
            if (isHero) {
              const pMat = new THREE.MeshPhysicalMaterial({
                color: new THREE.Color(initialPaintHex),
                metalness: 0.58,
                roughness: 0.16,
                clearcoat: 1.0,
                clearcoatRoughness: 0.04,
                envMapIntensity: 1.5,
              });
              pMat.name = mn;
              paintMaterials.push(pMat);
              cloned = pMat;
            } else {
              const pMat = new THREE.MeshStandardMaterial({
                color: new THREE.Color(initialPaintHex),
                metalness: 0.5,
                roughness: 0.24,
                envMapIntensity: 1.15,
              });
              pMat.name = mn;
              paintMaterials.push(pMat);
              cloned = pMat;
            }
          } else if (/glass|window/i.test(mn)) {
            if (isHero) {
              const gMat = new THREE.MeshPhysicalMaterial({
                color: 0x0c1622,
                metalness: 0.08,
                roughness: 0.04,
                ior: 1.52,
                reflectivity: 1.0,
                clearcoat: 1.0,
                clearcoatRoughness: 0.02,
                transparent: true,
                opacity: 0.38,
                depthWrite: false,
                envMapIntensity: 1.75,
                side: THREE.DoubleSide,
              });
              gMat.name = mn;
              glassMaterials.push(gMat);
              cloned = gMat;
            } else {
              const gMat = new THREE.MeshStandardMaterial({
                color: 0x0c1622,
                metalness: 0.8,
                roughness: 0.12,
                transparent: true,
                opacity: 0.78,
                envMapIntensity: 1.2,
              });
              gMat.name = mn;
              glassMaterials.push(gMat);
              cloned = gMat;
            }
          } else if (/headlight|whitelights/i.test(mn)) {
            const hMat = new THREE.MeshStandardMaterial({
              color: 0xffffff,
              emissive: 0xfff5de,
              emissiveIntensity: 1.2,
              roughness: 0.08,
              metalness: 0.2,
            });
            hMat.name = mn;
            headlightMaterials.push(hMat);
            cloned = hMat;
          } else if (/brakelight|taillight/i.test(mn)) {
            const tMat = new THREE.MeshStandardMaterial({
              color: 0x991b1b,
              emissive: 0xff2222,
              emissiveIntensity: 1.1,
              roughness: 0.12,
              metalness: 0.15,
            });
            tMat.name = mn;
            taillightMaterials.push(tMat);
            cloned = tMat;
          } else if (/bluelights/i.test(mn)) {
            const bMat = new THREE.MeshStandardMaterial({
              color: 0x2563eb,
              emissive: 0x3b82f6,
              emissiveIntensity: 1.8,
              roughness: 0.1,
              metalness: 0.15,
            });
            bMat.name = mn;
            cloned = bMat;
          } else if (/rim\s*1|^grey$/i.test(mn)) {
            const rMat = (origMat as THREE.MeshStandardMaterial).clone();
            rMat.color.set(initialRimHex);
            rMat.metalness = 0.88;
            rMat.roughness = 0.22;
            rMat.envMapIntensity = isHero ? 1.4 : 1.0;
            rimMaterials.push(rMat);
            cloned = rMat;
          } else {
            cloned = isHero ? origMat.clone() : origMat;
          }
          if (cloned) {
            matCloneMap.set(origMat.uuid, cloned);
          }
        }
        if (cloned) {
          obj.material = cloned;
        }
      }
    }
  });

  // Orient models whose length lies along the X axis (e.g., bus.glb) so front faces +Z
  root.updateMatrixWorld(true);
  const orientBox = new THREE.Box3().setFromObject(modelHolder);
  const orientSize = new THREE.Vector3();
  orientBox.getSize(orientSize);
  if (orientSize.x > orientSize.z * 1.2) {
    clone.rotation.y = Math.PI / 2;
    root.updateMatrixWorld(true);
  }

  // Update world matrices once so wheel bounds & overall scale are exact
  const fullBox = new THREE.Box3().setFromObject(modelHolder);
  const rawSize = new THREE.Vector3();
  const rawCenter = new THREE.Vector3();
  fullBox.getSize(rawSize);
  fullBox.getCenter(rawCenter);

  // Scale cleanly to each car's class dimensions (keeping aspect limits realistic)
  const baseScaleZ = rawSize.z > 0.1 ? spec.length / rawSize.z : 1.0;
  const rawRatioX = rawSize.x > 0.1 ? spec.width / (rawSize.x * baseScaleZ) : 1.0;
  const rawRatioY = rawSize.y > 0.1 ? spec.height / (rawSize.y * baseScaleZ) : 1.0;
  const scaleZ = baseScaleZ;
  const scaleX = baseScaleZ * THREE.MathUtils.clamp(rawRatioX, 0.84, 1.22);
  const scaleY = baseScaleZ * THREE.MathUtils.clamp(rawRatioY, 0.85, 1.32);

  modelHolder.scale.set(scaleX, scaleY, scaleZ);
  modelHolder.position.set(
    -rawCenter.x * scaleX,
    -fullBox.min.y * scaleY,
    -rawCenter.z * scaleZ
  );
  root.updateMatrixWorld(true);

  // Re-wrap each wheel cleanly into car-local steerPivot (Y-axis) -> spinPivot (X-axis)
  const wheels: LoadedGltfWheel[] = [];
  const excludedStaticNodes = new Set<THREE.Object3D>();
  if (steeringWheel) excludedStaticNodes.add(steeringWheel);

  for (const wInfo of wheelNodes) {
    const wNode = wInfo.node;
    excludedStaticNodes.add(wNode);
    const centerWorld = getMeshWorldCenter(wNode);
    const centerLocal = root.worldToLocal(centerWorld.clone());

    const steerPivot = new THREE.Group();
    steerPivot.name = `SteerPivot_${wInfo.name}`;
    steerPivot.position.copy(centerLocal);

    const spinPivot = new THREE.Group();
    spinPivot.name = `SpinPivot_${wInfo.name}`;
    steerPivot.add(spinPivot);

    root.add(steerPivot);
    steerPivot.updateMatrixWorld(true);
    spinPivot.updateMatrixWorld(true);

    if (wNode.children.length > 0) {
      const brakePads: THREE.Object3D[] = [];
      const spinningParts: THREE.Object3D[] = [];
      for (const ch of [...wNode.children]) {
        if (/brakepad|caliper/i.test(ch.name || '')) {
          brakePads.push(ch);
        } else {
          spinningParts.push(ch);
        }
      }
      for (const pad of brakePads) {
        steerPivot.attach(pad);
      }
      for (const part of spinningParts) {
        spinPivot.attach(part);
      }
      if (wNode.parent) {
        wNode.parent.remove(wNode);
      }
    } else {
      // Single-mesh wheel nodes (Quaternius GLBs)
      spinPivot.attach(wNode);
    }

    wheels.push({
      steerPivot,
      spinPivot,
      isFront: wInfo.isFront,
      side: wInfo.side,
      restY: centerLocal.y,
    });
  }

  // Merge static opaque meshes per material (keeps wheels, steering wheel, glass & lights separate)
  const excludedMats = new Set<THREE.Material>([
    ...glassMaterials,
    ...headlightMaterials,
    ...taillightMaterials,
  ]);
  for (const iNode of interiorNodes) {
    excludedStaticNodes.add(iNode);
  }
  mergeStaticCarMeshes(modelHolder, excludedStaticNodes, excludedMats, false, isHero);

  // Add lightweight 12-triangle underbody silhouette box strictly inside the opaque car body
  // to cast a crisp ground shadow without running 213,347 triangles through the shadow map!
  if (castShadow) {
    const shadowProxy = new THREE.Mesh(
      new THREE.BoxGeometry(spec.width * 0.78, Math.max(0.32, spec.height * 0.36), spec.length * 0.84),
      new THREE.MeshBasicMaterial({ color: 0x0b0d11 })
    );
    shadowProxy.position.set(0, Math.max(0.34, spec.height * 0.34), 0);
    shadowProxy.castShadow = true;
    shadowProxy.receiveShadow = false;
    shadowProxy.userData.ownedGeometry = true;
    root.add(shadowProxy);
  }

  const exhaustPositions = [
    new THREE.Vector3(-spec.width * 0.24, 0.26, -spec.length * 0.49),
    new THREE.Vector3(spec.width * 0.24, 0.26, -spec.length * 0.49),
  ];

  return {
    root,
    paintMaterials,
    rimMaterials,
    glassMaterials,
    headlightMaterials,
    taillightMaterials,
    wheels,
    steeringWheel,
    interiorNodes,
    exhaustPositions,
    driverEyeLocal: new THREE.Vector3(spec.width * 0.17, spec.height * 0.78, -0.08),
    dashCamLocal: new THREE.Vector3(spec.width * 0.16, spec.height * 0.76, 0.34),
  };
}
