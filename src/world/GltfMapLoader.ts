import * as THREE from 'three';
import { GLTFLoader } from 'three/addons/loaders/GLTFLoader.js';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';

export interface InstancedModelPart {
  geometry: THREE.BufferGeometry;
  material: THREE.Material;
}

export interface MapModelCatalog {
  pineTree: InstancedModelPart[];
  deciduousTree: InstancedModelPart[];
  palmTree: InstancedModelPart[];
  cypressTree: InstancedModelPart[];
  graniteCrag: InstancedModelPart[];
  towerSpire: InstancedModelPart[];
  glassTower: InstancedModelPart[];
  midrisePlaza: InstancedModelPart[];
  hangar: InstancedModelPart[];
  villa: InstancedModelPart[];
  chalet: InstancedModelPart[];
  barn: InstancedModelPart[];
  lighthouseScene: THREE.Group | null;
  bridgePylonScene: THREE.Group | null;
  harborCraneScene: THREE.Group | null;
  servicePlazaScene: THREE.Group | null;
  damScene: THREE.Group | null;
  cargoShipScene: THREE.Group | null;
  dispose: () => void;
}

const loader = new GLTFLoader();

async function loadGlbScene(url: string): Promise<THREE.Group | null> {
  try {
    const gltf = await loader.loadAsync(url);
    return gltf.scene;
  } catch {
    return null;
  }
}

function toNormalizedGeo(src: THREE.BufferGeometry, matrix: THREE.Matrix4, bakeColor?: THREE.Color): THREE.BufferGeometry {
  const g = src.index ? src.toNonIndexed() : src.clone();
  g.applyMatrix4(matrix);
  if (!g.attributes.normal) g.computeVertexNormals();
  for (const key of Object.keys(g.attributes)) {
    if (key !== 'position' && key !== 'normal' && key !== 'uv') {
      g.deleteAttribute(key);
    }
  }
  if (bakeColor) {
    if (g.attributes.uv) g.deleteAttribute('uv');
    const count = g.attributes.position.count;
    const cols = new Float32Array(count * 3);
    for (let i = 0; i < count; i++) {
      cols[i * 3] = bakeColor.r;
      cols[i * 3 + 1] = bakeColor.g;
      cols[i * 3 + 2] = bakeColor.b;
    }
    g.setAttribute('color', new THREE.BufferAttribute(cols, 3));
  }
  return g;
}

function extractParts(
  scene: THREE.Group | null,
  textures?: {
    rockMap?: THREE.Texture;
    glassMap?: THREE.Texture;
    glassEmissive?: THREE.Texture;
    terracottaMap?: THREE.Texture;
    timberMap?: THREE.Texture;
    warehouseMap?: THREE.Texture;
  }
): { parts: InstancedModelPart[]; materialsToDispose: THREE.Material[] } {
  const parts: InstancedModelPart[] = [];
  const mats: THREE.Material[] = [];
  if (!scene) return { parts, materialsToDispose: mats };

  const solidGeos: THREE.BufferGeometry[] = [];
  scene.updateMatrixWorld(true);
  scene.traverse((obj) => {
    if (!(obj instanceof THREE.Mesh)) return;
    const origMat = obj.material as THREE.MeshStandardMaterial;
    if (!origMat) return;
    const mn = (origMat.name || obj.name || '').toLowerCase();

    // Check special textured/emissive materials that stay separate
    let specialMat: THREE.Material | null = null;
    if (mn.includes('granite') && textures?.rockMap) {
      specialMat = new THREE.MeshLambertMaterial({
        color: 0xa2a09a,
        map: textures.rockMap,
      });
    } else if (mn.includes('curtainglass') && textures?.glassMap) {
      specialMat = new THREE.MeshLambertMaterial({
        map: textures.glassMap,
        emissiveMap: textures.glassEmissive,
        emissive: new THREE.Color(0xffffff),
        emissiveIntensity: 0.25,
      });
    } else if (mn.includes('terracotta') && textures?.terracottaMap) {
      specialMat = new THREE.MeshLambertMaterial({
        map: textures.terracottaMap,
        color: 0xd97450,
      });
    } else if (mn.includes('alpinetimber') && textures?.timberMap) {
      specialMat = new THREE.MeshLambertMaterial({
        map: textures.timberMap,
        color: 0x8b6243,
      });
    } else if (mn.includes('corrugatedmetal') && textures?.warehouseMap) {
      specialMat = new THREE.MeshLambertMaterial({
        map: textures.warehouseMap,
        color: 0xa2acb8,
      });
    } else if (
      mn.includes('crownaccent') ||
      mn.includes('lanternglow') ||
      mn.includes('beacon') ||
      mn.includes('trim')
    ) {
      const cloned = origMat.clone();
      cloned.emissiveIntensity = Math.max(1.2, cloned.emissiveIntensity || 1.2);
      specialMat = cloned;
    }

    if (specialMat) {
      const g = toNormalizedGeo(obj.geometry, obj.matrixWorld);
      mats.push(specialMat);
      parts.push({ geometry: g, material: specialMat });
    } else {
      // Bake flat PBR color into vertex colors and merge into ONE single draw call per model!
      const col = origMat.color ? origMat.color.clone() : new THREE.Color(0x9ca3af);
      solidGeos.push(toNormalizedGeo(obj.geometry, obj.matrixWorld, col));
    }
  });

  if (solidGeos.length > 0) {
    let merged: THREE.BufferGeometry | null = null;
    if (solidGeos.length === 1) {
      merged = solidGeos[0];
    } else {
      try {
        merged = mergeGeometries(solidGeos, false);
      } catch {
        merged = null;
      }
      for (const g of solidGeos) g.dispose();
    }
    if (merged) {
      const mat = new THREE.MeshLambertMaterial({
        color: 0xffffff,
        vertexColors: true,
      });
      mats.push(mat);
      parts.unshift({ geometry: merged, material: mat });
    }
  }

  return { parts, materialsToDispose: mats };
}

export async function loadMapModelCatalog(textures?: {
  rockMap?: THREE.Texture;
  glassMap?: THREE.Texture;
  glassEmissive?: THREE.Texture;
  terracottaMap?: THREE.Texture;
  timberMap?: THREE.Texture;
  warehouseMap?: THREE.Texture;
}): Promise<MapModelCatalog> {
  const [
    pineScene,
    oakScene,
    palmScene,
    cypressScene,
    rockScene,
    towerScene,
    glassTowerScene,
    midriseScene,
    hangarScene,
    villaScene,
    chaletScene,
    barnScene,
    lighthouseScene,
    bridgePylonScene,
    harborCraneScene,
    servicePlazaScene,
    damScene,
    cargoShipScene,
  ] = await Promise.all([
    loadGlbScene('/assets/models/map-pine-tree.glb'),
    loadGlbScene('/assets/models/map-deciduous-tree.glb'),
    loadGlbScene('/assets/models/map-palm-tree.glb'),
    loadGlbScene('/assets/models/map-cypress-tree.glb'),
    loadGlbScene('/assets/models/map-granite-crag.glb'),
    loadGlbScene('/assets/models/map-tower-spire.glb'),
    loadGlbScene('/assets/models/map-glass-tower.glb'),
    loadGlbScene('/assets/models/map-midrise-plaza.glb'),
    loadGlbScene('/assets/models/map-hangar.glb'),
    loadGlbScene('/assets/models/map-villa.glb'),
    loadGlbScene('/assets/models/map-chalet.glb'),
    loadGlbScene('/assets/models/map-barn.glb'),
    loadGlbScene('/assets/models/map-lighthouse.glb'),
    loadGlbScene('/assets/models/map-bridge-pylon.glb'),
    loadGlbScene('/assets/models/map-harbor-crane.glb'),
    loadGlbScene('/assets/models/map-service-plaza.glb'),
    loadGlbScene('/assets/models/map-dam.glb'),
    loadGlbScene('/assets/models/map-cargo-ship.glb'),
  ]);

  const pine = extractParts(pineScene, textures);
  const oak = extractParts(oakScene, textures);
  const palm = extractParts(palmScene, textures);
  const cypress = extractParts(cypressScene, textures);
  const rock = extractParts(rockScene, textures);
  const tower = extractParts(towerScene, textures);
  const glassTower = extractParts(glassTowerScene, textures);
  const midrise = extractParts(midriseScene, textures);
  const hangar = extractParts(hangarScene, textures);
  const villa = extractParts(villaScene, textures);
  const chalet = extractParts(chaletScene, textures);
  const barn = extractParts(barnScene, textures);

  const buckets = [
    pine,
    oak,
    palm,
    cypress,
    rock,
    tower,
    glassTower,
    midrise,
    hangar,
    villa,
    chalet,
    barn,
  ];
  const allGeos: THREE.BufferGeometry[] = buckets.flatMap((b) => b.parts.map((p) => p.geometry));
  const allMats: THREE.Material[] = buckets.flatMap((b) => b.materialsToDispose);

  for (const landmark of [
    lighthouseScene,
    bridgePylonScene,
    harborCraneScene,
    servicePlazaScene,
    damScene,
    cargoShipScene,
  ]) {
    if (!landmark) continue;
    landmark.traverse((obj) => {
      if (obj instanceof THREE.Mesh) {
        obj.castShadow = landmark === servicePlazaScene || landmark === bridgePylonScene;
        obj.receiveShadow = true;
      }
    });
  }

  return {
    pineTree: pine.parts,
    deciduousTree: oak.parts,
    palmTree: palm.parts,
    cypressTree: cypress.parts,
    graniteCrag: rock.parts,
    towerSpire: tower.parts,
    glassTower: glassTower.parts,
    midrisePlaza: midrise.parts,
    hangar: hangar.parts,
    villa: villa.parts,
    chalet: chalet.parts,
    barn: barn.parts,
    lighthouseScene,
    bridgePylonScene,
    harborCraneScene,
    servicePlazaScene,
    damScene,
    cargoShipScene,
    dispose: () => {
      for (const g of allGeos) g.dispose();
      for (const m of allMats) m.dispose();
      // Landmark scenes (cloned into the world) and the original extracted
      // GLB scenes own geometries/materials that were never freed.
      const seenGeo = new Set<THREE.BufferGeometry>();
      const seenMat = new Set<THREE.Material>();
      for (const scene of [
        pineScene,
        oakScene,
        palmScene,
        cypressScene,
        rockScene,
        towerScene,
        glassTowerScene,
        midriseScene,
        hangarScene,
        villaScene,
        chaletScene,
        barnScene,
        lighthouseScene,
        bridgePylonScene,
        harborCraneScene,
        servicePlazaScene,
        damScene,
        cargoShipScene,
      ]) {
        scene?.traverse((obj) => {
          const mesh = obj as THREE.Mesh;
          if (mesh.geometry && !seenGeo.has(mesh.geometry)) {
            seenGeo.add(mesh.geometry);
            mesh.geometry.dispose();
          }
          const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
          const mats = Array.isArray(mat) ? mat : mat ? [mat] : [];
          for (const m of mats) {
            if (!seenMat.has(m)) {
              seenMat.add(m);
              m.dispose();
            }
          }
        });
      }
    },
  };
}
