import * as THREE from 'three';
import { CHUNK_SIZE } from '../game/GameConfig';
import { RegionId } from '../game/types';
import { ProceduralTexturePack } from '../utils/ProceduralTextures';
import { mulberry32 } from '../utils/MathUtils';
import { CollisionSystem } from '../physics/CollisionSystem';
import { RoadNetwork } from './RoadNetwork';
import { TerrainSystem } from './Terrain';

export interface WorldMaterials {
  asphalt: THREE.MeshStandardMaterial;
  dirtRoad: THREE.MeshStandardMaterial;
  bridge: THREE.MeshStandardMaterial;
  concrete: THREE.MeshStandardMaterial;
  glassTower: THREE.MeshStandardMaterial;
  concreteBuilding: THREE.MeshStandardMaterial;
  warehouse: THREE.MeshStandardMaterial;
  lampPost: THREE.MeshStandardMaterial;
  lampBulb: THREE.MeshStandardMaterial;
  trunk: THREE.MeshStandardMaterial;
  foliage: THREE.MeshStandardMaterial;
  rock: THREE.MeshStandardMaterial;
  containerRed: THREE.MeshStandardMaterial;
  containerBlue: THREE.MeshStandardMaterial;
  containerAmber: THREE.MeshStandardMaterial;
  terrain: THREE.MeshStandardMaterial;
  neonAmber: THREE.MeshStandardMaterial;
  neonCyan: THREE.MeshStandardMaterial;
  chevronRed: THREE.MeshStandardMaterial;
  terracotta: THREE.MeshStandardMaterial;
  woodDark: THREE.MeshStandardMaterial;
  steelLight: THREE.MeshStandardMaterial;
}

export interface SharedChunkGeometries {
  unitBox: THREE.BoxGeometry;
  rock: THREE.DodecahedronGeometry;
  trunk: THREE.CylinderGeometry;
  pineLower: THREE.ConeGeometry;
  pineUpper: THREE.ConeGeometry;
  roundCanopy: THREE.DodecahedronGeometry;
  cypress: THREE.ConeGeometry;
  pitchedRoof: THREE.ConeGeometry;
  silo: THREE.CylinderGeometry;
  dispose: () => void;
}

export function createSharedChunkGeometries(): SharedChunkGeometries {
  const unitBox = new THREE.BoxGeometry(1, 1, 1);
  const rock = new THREE.DodecahedronGeometry(1, 1);
  const trunk = new THREE.CylinderGeometry(0.26, 0.44, 1, 6);
  const pineLower = new THREE.ConeGeometry(2.7, 5.2, 7);
  const pineUpper = new THREE.ConeGeometry(1.9, 4.4, 7);
  const roundCanopy = new THREE.DodecahedronGeometry(2.6, 0);
  const cypress = new THREE.ConeGeometry(1.1, 8.8, 7);
  const pitchedRoof = new THREE.ConeGeometry(0.82, 1, 4);
  pitchedRoof.rotateY(Math.PI / 4);
  const silo = new THREE.CylinderGeometry(2.6, 2.7, 1, 10);
  return {
    unitBox,
    rock,
    trunk,
    pineLower,
    pineUpper,
    roundCanopy,
    cypress,
    pitchedRoof,
    silo,
    dispose: () => {
      unitBox.dispose();
      rock.dispose();
      trunk.dispose();
      pineLower.dispose();
      pineUpper.dispose();
      roundCanopy.dispose();
      cypress.dispose();
      pitchedRoof.dispose();
      silo.dispose();
    },
  };
}

export function createWorldMaterials(textures: ProceduralTexturePack): WorldMaterials {
  return {
    asphalt: new THREE.MeshStandardMaterial({
      map: textures.roadSurfaceMap,
      roughnessMap: textures.asphaltRoughness,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.08,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.16,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    dirtRoad: new THREE.MeshStandardMaterial({
      map: textures.dirtRoadMap,
      bumpMap: textures.terrainDetailBump,
      bumpScale: 0.14,
      roughness: 0.97,
      metalness: 0.0,
      envMapIntensity: 0.12,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    bridge: new THREE.MeshStandardMaterial({
      map: textures.roadSurfaceMap,
      bumpMap: textures.asphaltBump,
      bumpScale: 0.06,
      roughness: 0.88,
      metalness: 0.02,
      envMapIntensity: 0.18,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    concrete: new THREE.MeshStandardMaterial({
      map: textures.concreteMap,
      roughness: 0.92,
      metalness: 0.0,
      envMapIntensity: 0.18,
    }),
    glassTower: new THREE.MeshStandardMaterial({
      map: textures.buildingGlassMap,
      emissiveMap: textures.buildingGlassEmissive,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.22,
      metalness: 0.45,
      roughness: 0.36,
      envMapIntensity: 0.65,
    }),
    concreteBuilding: new THREE.MeshStandardMaterial({
      map: textures.buildingConcreteMap,
      emissiveMap: textures.buildingConcreteEmissive,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.16,
      metalness: 0.05,
      roughness: 0.85,
      envMapIntensity: 0.25,
    }),
    warehouse: new THREE.MeshStandardMaterial({
      map: textures.warehouseMap,
      metalness: 0.22,
      roughness: 0.78,
      envMapIntensity: 0.25,
    }),
    lampPost: new THREE.MeshStandardMaterial({
      color: 0x353942,
      metalness: 0.65,
      roughness: 0.42,
      envMapIntensity: 0.4,
    }),
    lampBulb: new THREE.MeshStandardMaterial({
      color: 0xffe8c2,
      emissive: 0xffd08a,
      emissiveIntensity: 0.45,
      roughness: 0.2,
    }),
    trunk: new THREE.MeshStandardMaterial({
      color: 0x4a3525,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.12,
    }),
    foliage: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.9,
      metalness: 0.0,
      envMapIntensity: 0.16,
    }),
    rock: new THREE.MeshStandardMaterial({
      color: 0x6f7276,
      bumpMap: textures.terrainDetailBump,
      bumpScale: 0.28,
      roughness: 0.94,
      metalness: 0.0,
      envMapIntensity: 0.15,
    }),
    containerRed: new THREE.MeshStandardMaterial({ color: 0x9e322a, roughness: 0.72, metalness: 0.15, envMapIntensity: 0.22 }),
    containerBlue: new THREE.MeshStandardMaterial({ color: 0x264e70, roughness: 0.72, metalness: 0.15, envMapIntensity: 0.22 }),
    containerAmber: new THREE.MeshStandardMaterial({ color: 0xb87a24, roughness: 0.72, metalness: 0.15, envMapIntensity: 0.22 }),
    terrain: new THREE.MeshStandardMaterial({
      map: textures.grassMap,
      bumpMap: textures.terrainDetailBump,
      bumpScale: 0.22,
      vertexColors: true,
      roughness: 0.96,
      metalness: 0.0,
      envMapIntensity: 0.12,
    }),
    neonAmber: new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
    neonCyan: new THREE.MeshStandardMaterial({
      color: 0x06b6d4,
      emissive: 0x06b6d4,
      emissiveIntensity: 1.5,
      roughness: 0.2,
    }),
    chevronRed: new THREE.MeshStandardMaterial({
      color: 0xdc2626,
      emissive: 0xdc2626,
      emissiveIntensity: 0.35,
      roughness: 0.4,
    }),
    terracotta: new THREE.MeshStandardMaterial({
      color: 0xa64b2a,
      roughness: 0.86,
      metalness: 0.02,
    }),
    woodDark: new THREE.MeshStandardMaterial({
      color: 0x5c3d28,
      roughness: 0.92,
      metalness: 0.0,
    }),
    steelLight: new THREE.MeshStandardMaterial({
      color: 0xc2c8d1,
      roughness: 0.42,
      metalness: 0.72,
    }),
  };
}

const _dummy = new THREE.Object3D();
const _color = new THREE.Color();

/**
 * Fully instanced WorldChunk — reduces draw calls from 400+ down to ~6-10 per chunk while boosting realism!
 */
export class WorldChunk {
  public readonly cx: number;
  public readonly cz: number;
  public readonly key: string;
  public readonly group = new THREE.Group();
  public readonly region: RegionId;
  private colliderIds: string[] = [];
  private localGeometries: THREE.BufferGeometry[] = [];
  private shadowCasters: THREE.Mesh[] = [];
  private shadowsActive = true;

  constructor(
    cx: number,
    cz: number,
    roads: RoadNetwork,
    terrain: TerrainSystem,
    materials: WorldMaterials,
    sharedGeos: SharedChunkGeometries,
    collisions: CollisionSystem
  ) {
    this.cx = cx;
    this.cz = cz;
    this.key = `${cx},${cz}`;

    const worldX0 = cx * CHUNK_SIZE;
    const worldZ0 = cz * CHUNK_SIZE;
    this.region = roads.getRegionAt(worldX0 + CHUNK_SIZE * 0.5, worldZ0 + CHUNK_SIZE * 0.5);

    const rng = mulberry32(((cx + 500) * 73856093) ^ ((cz + 500) * 19349663));

    this.buildTerrainPatch(worldX0, worldZ0, terrain, roads, materials);
    this.populateInstancedProps(worldX0, worldZ0, roads, terrain, materials, sharedGeos, collisions, rng);
  }

  private buildTerrainPatch(
    x0: number,
    z0: number,
    terrain: TerrainSystem,
    roads: RoadNetwork,
    materials: WorldMaterials
  ): void {
    const segs = 12;
    const geo = new THREE.PlaneGeometry(CHUNK_SIZE, CHUNK_SIZE, segs, segs);
    geo.rotateX(-Math.PI / 2);
    const pos = geo.attributes.position as THREE.BufferAttribute;
    const colors = new Float32Array(pos.count * 3);

    for (let i = 0; i < pos.count; i++) {
      const wx = x0 + CHUNK_SIZE * 0.5 + pos.getX(i);
      const wz = z0 + CHUNK_SIZE * 0.5 + pos.getZ(i);
      const h = terrain.getHeightAt(wx, wz);
      pos.setY(i, h - 0.05);

      const reg = roads.getRegionAt(wx, wz);
      if (h < -0.4) {
        _color.setHex(0xb8a378); // sunlit coastal seabed
      } else if (reg === 'downtown') {
        _color.setHex(0x4b4f56); // urban plaza stone
      } else if (reg === 'industrial') {
        _color.setHex(0x5a5b58); // industrial gravel yard
      } else if (reg === 'coastal') {
        _color.setHex(h < 2.6 ? 0xdec89c : h > 11 ? 0x8f8878 : 0x5c7548); // sandy cove, limestone cliff, maquis
      } else if (reg === 'mountain') {
        if (h > 31) _color.setHex(0xdce5ee); // snow-dusted alpine peaks!
        else if (h > 22) _color.setHex(0x888b8d); // limestone alpine ridge
        else if (h > 13) _color.setHex(0x5e6e4f); // high alpine meadow
        else _color.setHex(0x3a5532); // deep conifer forest floor
      } else {
        // Countryside: patchwork of lush pastures & sunlit golden wheat fields
        const fieldNoise = Math.sin(wx * 0.018) * Math.cos(wz * 0.016);
        _color.setHex(fieldNoise > 0.25 ? 0x9b8c49 : 0x58773c);
      }

      const shade = 0.88 + Math.sin(wx * 0.06) * Math.cos(wz * 0.06) * 0.12;
      colors[i * 3] = _color.r * shade;
      colors[i * 3 + 1] = _color.g * shade;
      colors[i * 3 + 2] = _color.b * shade;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    this.localGeometries.push(geo);

    const mesh = new THREE.Mesh(geo, materials.terrain);
    mesh.position.set(x0 + CHUNK_SIZE * 0.5, 0, z0 + CHUNK_SIZE * 0.5);
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  private addInst(
    geo: THREE.BufferGeometry,
    mat: THREE.Material,
    matrices: THREE.Matrix4[],
    colors?: THREE.Color[],
    castShadow = false
  ): void {
    if (matrices.length === 0) return;
    const inst = new THREE.InstancedMesh(geo, mat, matrices.length);
    for (let i = 0; i < matrices.length; i++) {
      inst.setMatrixAt(i, matrices[i]);
      if (colors) inst.setColorAt(i, colors[i]);
    }
    inst.castShadow = castShadow;
    inst.receiveShadow = true;
    inst.computeBoundingSphere();
    if (castShadow) this.shadowCasters.push(inst);
    this.group.add(inst);
  }

  public setShadowCasting(active: boolean): void {
    if (this.shadowsActive === active) return;
    this.shadowsActive = active;
    for (let i = 0; i < this.shadowCasters.length; i++) {
      this.shadowCasters[i].castShadow = active;
    }
  }

  private populateInstancedProps(
    x0: number,
    z0: number,
    roads: RoadNetwork,
    terrain: TerrainSystem,
    materials: WorldMaterials,
    shared: SharedChunkGeometries,
    collisions: CollisionSystem,
    rng: () => number
  ): void {
    const glassM: THREE.Matrix4[] = [];
    const concBldgM: THREE.Matrix4[] = [];
    const roofM: THREE.Matrix4[] = [];
    const neonAmberM: THREE.Matrix4[] = [];
    const neonCyanM: THREE.Matrix4[] = [];
    const warehouseM: THREE.Matrix4[] = [];
    const contRedM: THREE.Matrix4[] = [];
    const contBlueM: THREE.Matrix4[] = [];
    const contAmberM: THREE.Matrix4[] = [];
    const rockM: THREE.Matrix4[] = [];
    const trunkM: THREE.Matrix4[] = [];
    const pineLowM: THREE.Matrix4[] = [];
    const pineLowC: THREE.Color[] = [];
    const pineUpM: THREE.Matrix4[] = [];
    const pineUpC: THREE.Color[] = [];
    const roundM: THREE.Matrix4[] = [];
    const roundC: THREE.Color[] = [];
    const cypressM: THREE.Matrix4[] = [];
    const terracottaRoofM: THREE.Matrix4[] = [];
    const woodRoofM: THREE.Matrix4[] = [];
    const siloM: THREE.Matrix4[] = [];
    const stackM: THREE.Matrix4[] = [];

    const addBoxCollider = (x: number, z: number, w: number, d: number, kind: string) => {
      const id = `${this.key}_${this.colliderIds.length}`;
      this.colliderIds.push(id);
      collisions.addStaticBox({
        id,
        minX: x - w * 0.5,
        maxX: x + w * 0.5,
        minZ: z - d * 0.5,
        maxZ: z + d * 0.5,
        kind,
      });
    };

    const pushBox = (arr: THREE.Matrix4[], x: number, y: number, z: number, sx: number, sy: number, sz: number, ry = 0) => {
      _dummy.position.set(x, y, z);
      _dummy.rotation.set(0, ry, 0);
      _dummy.scale.set(sx, sy, sz);
      _dummy.updateMatrix();
      arr.push(_dummy.matrix.clone());
    };

    const getMinGroundY = (wx: number, wz: number, hw: number, hd: number) =>
      Math.min(
        terrain.getHeightAt(wx, wz),
        terrain.getHeightAt(wx - hw, wz - hd),
        terrain.getHeightAt(wx + hw, wz - hd),
        terrain.getHeightAt(wx - hw, wz + hd),
        terrain.getHeightAt(wx + hw, wz + hd)
      );

    const pushTree = (x: number, y: number, z: number, scale: number, isPine: boolean) => {
      // Sink trunk slightly below slope surface so it never floats on hillsides
      pushBox(trunkM, x, y + 1.45 * scale, z, scale, 4.6 * scale, scale, rng() * Math.PI * 2);
      if (isPine) {
        const tint = rng() > 0.5 ? 0x294b2e : 0x345b36;
        _dummy.position.set(x, y + 4.8 * scale, z);
        _dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        _dummy.scale.set(scale * (0.9 + rng() * 0.2), scale * (0.95 + rng() * 0.25), scale * (0.9 + rng() * 0.2));
        _dummy.updateMatrix();
        pineLowM.push(_dummy.matrix.clone());
        pineLowC.push(new THREE.Color(tint));

        _dummy.position.set(x, y + 7.4 * scale, z);
        _dummy.scale.multiplyScalar(0.86);
        _dummy.updateMatrix();
        pineUpM.push(_dummy.matrix.clone());
        pineUpC.push(new THREE.Color(tint).offsetHSL(0, 0, 0.04));
      } else {
        const tint = rng() > 0.5 ? 0x4b7434 : 0x5c853f;
        _dummy.position.set(x, y + 4.7 * scale, z);
        _dummy.rotation.set(0, rng() * Math.PI * 2, 0);
        _dummy.scale.set(scale * (0.9 + rng() * 0.25), scale * (0.85 + rng() * 0.25), scale * (0.9 + rng() * 0.25));
        _dummy.updateMatrix();
        roundM.push(_dummy.matrix.clone());
        roundC.push(new THREE.Color(tint));
      }
    };

    if (this.region === 'downtown') {
      for (let lx = 20; lx < CHUNK_SIZE; lx += 40) {
        for (let lz = 20; lz < CHUNK_SIZE; lz += 40) {
          const wx = x0 + lx;
          const wz = z0 + lz;
          if (roads.isOnRoadOrShoulder(wx, wz, 15.5)) continue;
          if (Math.hypot(wx - 58, wz - 22) < 22) continue;

          const w = 18 + rng() * 14;
          const d = 18 + rng() * 14;
          const baseH = getMinGroundY(wx, wz, w * 0.5, d * 0.5) - 0.5;
          const distCenter = Math.hypot(wx, wz);
          const isTall = distCenter < 165 && rng() > 0.25;
          const h = (isTall ? 40 + rng() * 72 : 16 + rng() * 28) + 0.5;

          pushBox(rng() > 0.35 ? glassM : concBldgM, wx, baseH + h * 0.5, wz, w, h, d);
          const roofH = 2.2 + rng() * 3.4;
          pushBox(roofM, wx, baseH + h + roofH * 0.5, wz, w * 0.7, roofH, d * 0.7);
          if (isTall && rng() > 0.45) {
            pushBox(rng() > 0.5 ? neonAmberM : neonCyanM, wx, baseH + h - 2.2, wz, w + 0.3, 0.7, d + 0.3);
          }
          addBoxCollider(wx, wz, w, d, 'building');
        }
      }
    } else if (this.region === 'industrial') {
      for (let i = 0; i < 6; i++) {
        const wx = x0 + 18 + rng() * (CHUNK_SIZE - 36);
        const wz = z0 + 18 + rng() * (CHUNK_SIZE - 36);
        if (roads.isOnRoadOrShoulder(wx, wz, 16)) continue;
        if (Math.hypot(wx - 405, wz - 102) < 22) continue;
        const centerH = terrain.getHeightAt(wx, wz);
        if (centerH < -0.5) continue;

        if (rng() > 0.42) {
          const w = 22 + rng() * 18;
          const d = 14 + rng() * 12;
          const baseH = getMinGroundY(wx, wz, w * 0.5, d * 0.5) - 0.6;
          const h = 9 + rng() * 7 + (centerH - baseH);
          pushBox(warehouseM, wx, baseH + h * 0.5, wz, w, h, d);
          if (rng() > 0.55) {
            pushBox(stackM, wx + w * 0.35, baseH + 13.5, wz, 0.85, 29, 0.85);
          }
          addBoxCollider(wx, wz, w, d, 'warehouse');
        } else {
          const stack = 1 + Math.floor(rng() * 3);
          const baseH = getMinGroundY(wx, wz, 6, 2.1) - 0.25;
          const targetArr = [contRedM, contBlueM, contAmberM][i % 3];
          for (let s = 0; s < stack; s++) {
            pushBox(targetArr, wx, baseH + 1.6 + s * 3.2, wz, 12, 3.2, 4.2);
          }
          addBoxCollider(wx, wz, 12, 4.2, 'container');
        }
      }
    } else if (this.region === 'coastal') {
      for (let i = 0; i < 18; i++) {
        const wx = x0 + 10 + rng() * (CHUNK_SIZE - 20);
        const wz = z0 + 10 + rng() * (CHUNK_SIZE - 20);
        const centerH = terrain.getHeightAt(wx, wz);
        if (centerH < 0.25 || roads.isOnRoadOrShoulder(wx, wz, 13)) continue;

        if (rng() > 0.78 && centerH > 2.2) {
          const w = 11 + rng() * 6;
          const d = 9 + rng() * 5;
          const baseH = getMinGroundY(wx, wz, w * 0.5, d * 0.5) - 0.8;
          const h = 5.5 + rng() * 3.5 + (centerH - baseH);
          pushBox(concBldgM, wx, baseH + h * 0.5, wz, w, h, d);
          pushBox(terracottaRoofM, wx, baseH + h + 1.7, wz, w * 0.96, 3.4, d * 0.96);
          addBoxCollider(wx, wz, w, d, 'villa');
        } else if (rng() > 0.5) {
          const r = 2.8 + rng() * 5.8;
          _dummy.position.set(wx, centerH - r * 0.05, wz);
          _dummy.rotation.set(rng() * 0.5, rng() * Math.PI, rng() * 0.5);
          _dummy.scale.set(r * 1.3, r * 0.78, r * 1.05);
          _dummy.updateMatrix();
          rockM.push(_dummy.matrix.clone());
        } else if (rng() > 0.4) {
          const sc = 0.85 + rng() * 0.55;
          pushBox(cypressM, wx, centerH + 3.8 * sc, wz, sc, sc * 1.08, sc, rng() * Math.PI);
        } else {
          pushTree(wx, centerH, wz, 0.88 + rng() * 0.45, false);
        }
      }
    } else if (this.region === 'mountain') {
      for (let i = 0; i < 30; i++) {
        const wx = x0 + 8 + rng() * (CHUNK_SIZE - 16);
        const wz = z0 + 8 + rng() * (CHUNK_SIZE - 16);
        const centerH = terrain.getHeightAt(wx, wz);
        if (centerH < 0 || roads.isOnRoadOrShoulder(wx, wz, 12)) continue;

        if (i === 0 && rng() > 0.58 && centerH > 6 && centerH < 24) {
          const w = 10;
          const d = 8.5;
          const baseH = getMinGroundY(wx, wz, w * 0.5, d * 0.5) - 1.2;
          const h = 5.4 + (centerH - baseH);
          pushBox(concBldgM, wx, baseH + h * 0.5, wz, w, h, d);
          pushBox(woodRoofM, wx, baseH + h + 2.1, wz, w * 1.05, 4.2, d * 1.05);
          addBoxCollider(wx, wz, w, d, 'chalet');
        } else if (rng() > 0.72 || centerH > 27) {
          const r = 3.5 + rng() * 7.2;
          _dummy.position.set(wx, centerH - r * 0.12, wz);
          _dummy.rotation.set(rng() * 0.4, rng() * Math.PI, rng() * 0.4);
          _dummy.scale.set(r * 1.35, r * (centerH > 26 ? 1.3 : 0.9), r * 1.15);
          _dummy.updateMatrix();
          rockM.push(_dummy.matrix.clone());
        } else {
          pushTree(wx, centerH, wz, 0.9 + rng() * 0.72, true);
        }
      }
    } else {
      for (let i = 0; i < 22; i++) {
        const wx = x0 + 10 + rng() * (CHUNK_SIZE - 20);
        const wz = z0 + 10 + rng() * (CHUNK_SIZE - 20);
        const centerH = terrain.getHeightAt(wx, wz);
        if (centerH < 0.1 || roads.isOnRoadOrShoulder(wx, wz, 12)) continue;

        if (i === 0 && rng() > 0.32) {
          const baseH = getMinGroundY(wx, wz, 7, 5) - 0.8;
          const h = 7 + (centerH - baseH);
          pushBox(contRedM, wx, baseH + h * 0.5, wz, 14, h, 10);
          pushBox(woodRoofM, wx, baseH + h + 1.6, wz, 14.5, 3.6, 10.6);
          pushBox(siloM, wx + 9.2, baseH + 6.0, wz, 1, 14, 1);
          addBoxCollider(wx, wz, 14, 10, 'barn');
        } else if (rng() > 0.82) {
          const r = 1.6 + rng() * 2.2;
          _dummy.position.set(wx, centerH - r * 0.08, wz);
          _dummy.rotation.set(0, rng() * Math.PI, 0);
          _dummy.scale.set(r * 1.3, r * 0.7, r);
          _dummy.updateMatrix();
          rockM.push(_dummy.matrix.clone());
        } else {
          pushTree(wx, centerH, wz, 0.88 + rng() * 0.5, rng() > 0.65);
        }
      }
    }

    // Batch EVERYTHING into InstancedMesh calls!
    this.addInst(shared.unitBox, materials.glassTower, glassM, undefined, true);
    this.addInst(shared.unitBox, materials.concreteBuilding, concBldgM, undefined, true);
    this.addInst(shared.unitBox, materials.concrete, roofM);
    this.addInst(shared.unitBox, materials.neonAmber, neonAmberM);
    this.addInst(shared.unitBox, materials.neonCyan, neonCyanM);
    this.addInst(shared.unitBox, materials.warehouse, warehouseM, undefined, true);
    this.addInst(shared.unitBox, materials.containerRed, contRedM);
    this.addInst(shared.unitBox, materials.containerBlue, contBlueM);
    this.addInst(shared.unitBox, materials.containerAmber, contAmberM);
    this.addInst(shared.rock, materials.rock, rockM);
    this.addInst(shared.trunk, materials.trunk, trunkM);
    this.addInst(shared.pineLower, materials.foliage, pineLowM, pineLowC);
    this.addInst(shared.pineUpper, materials.foliage, pineUpM, pineUpC);
    this.addInst(shared.roundCanopy, materials.foliage, roundM, roundC);
    this.addInst(
      shared.cypress,
      materials.foliage,
      cypressM,
      cypressM.map(() => new THREE.Color(0x2d4f32))
    );
    this.addInst(shared.pitchedRoof, materials.terracotta, terracottaRoofM);
    this.addInst(shared.pitchedRoof, materials.woodDark, woodRoofM);
    this.addInst(shared.silo, materials.steelLight, siloM);
    this.addInst(shared.silo, materials.concrete, stackM);
  }

  public dispose(collisions: CollisionSystem): void {
    for (const id of this.colliderIds) {
      collisions.removeStaticBox(id);
    }
    this.colliderIds = [];
    for (const g of this.localGeometries) {
      g.dispose();
    }
    this.localGeometries = [];
  }
}
