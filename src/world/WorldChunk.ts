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
}

export function createWorldMaterials(textures: ProceduralTexturePack): WorldMaterials {
  return {
    asphalt: new THREE.MeshStandardMaterial({
      map: textures.roadSurfaceMap,
      roughnessMap: textures.asphaltRoughness,
      roughness: 0.78,
      metalness: 0.08,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    dirtRoad: new THREE.MeshStandardMaterial({
      map: textures.dirtRoadMap,
      roughness: 0.94,
      metalness: 0.02,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    bridge: new THREE.MeshStandardMaterial({
      map: textures.roadSurfaceMap,
      roughness: 0.7,
      metalness: 0.14,
      polygonOffset: true,
      polygonOffsetFactor: -1,
    }),
    concrete: new THREE.MeshStandardMaterial({
      map: textures.concreteMap,
      roughness: 0.88,
      metalness: 0.06,
    }),
    glassTower: new THREE.MeshStandardMaterial({
      map: textures.buildingGlassMap,
      emissiveMap: textures.buildingGlassEmissive,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.25,
      metalness: 0.65,
      roughness: 0.24,
      envMapIntensity: 1.2,
    }),
    concreteBuilding: new THREE.MeshStandardMaterial({
      map: textures.buildingConcreteMap,
      emissiveMap: textures.buildingConcreteEmissive,
      emissive: new THREE.Color(0xffffff),
      emissiveIntensity: 0.2,
      metalness: 0.12,
      roughness: 0.76,
    }),
    warehouse: new THREE.MeshStandardMaterial({
      map: textures.warehouseMap,
      metalness: 0.35,
      roughness: 0.68,
    }),
    lampPost: new THREE.MeshStandardMaterial({
      color: 0x353942,
      metalness: 0.7,
      roughness: 0.4,
    }),
    lampBulb: new THREE.MeshStandardMaterial({
      color: 0xffe8c2,
      emissive: 0xffd08a,
      emissiveIntensity: 0.4,
      roughness: 0.2,
    }),
    trunk: new THREE.MeshStandardMaterial({
      color: 0x4b382a,
      roughness: 0.94,
      metalness: 0.0,
    }),
    foliage: new THREE.MeshStandardMaterial({
      color: 0xffffff,
      roughness: 0.88,
      metalness: 0.0,
    }),
    rock: new THREE.MeshStandardMaterial({
      color: 0x5c6066,
      roughness: 0.9,
      metalness: 0.05,
    }),
    containerRed: new THREE.MeshStandardMaterial({ color: 0x9e322a, roughness: 0.65, metalness: 0.25 }),
    containerBlue: new THREE.MeshStandardMaterial({ color: 0x264e70, roughness: 0.65, metalness: 0.25 }),
    containerAmber: new THREE.MeshStandardMaterial({ color: 0xb87a24, roughness: 0.65, metalness: 0.25 }),
    terrain: new THREE.MeshStandardMaterial({
      vertexColors: true,
      roughness: 0.95,
      metalness: 0.0,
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
  };
}

export class WorldChunk {
  public readonly cx: number;
  public readonly cz: number;
  public readonly key: string;
  public readonly group = new THREE.Group();
  public readonly region: RegionId;
  private colliderIds: string[] = [];

  constructor(
    cx: number,
    cz: number,
    roads: RoadNetwork,
    terrain: TerrainSystem,
    materials: WorldMaterials,
    collisions: CollisionSystem
  ) {
    this.cx = cx;
    this.cz = cz;
    this.key = `${cx},${cz}`;

    const worldX0 = cx * CHUNK_SIZE;
    const worldZ0 = cz * CHUNK_SIZE;
    const centerX = worldX0 + CHUNK_SIZE * 0.5;
    const centerZ = worldZ0 + CHUNK_SIZE * 0.5;
    this.region = roads.getRegionAt(centerX, centerZ);

    const rng = mulberry32(((cx + 500) * 73856093) ^ ((cz + 500) * 19349663));

    // Build chunk terrain mesh with vertex biome coloring
    this.buildTerrainPatch(worldX0, worldZ0, terrain, roads, materials);

    // Populate region-appropriate modular architecture & vegetation
    this.populateProps(worldX0, worldZ0, roads, terrain, materials, collisions, rng);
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
    const col = new THREE.Color();

    for (let i = 0; i < pos.count; i++) {
      const wx = x0 + CHUNK_SIZE * 0.5 + pos.getX(i);
      const wz = z0 + CHUNK_SIZE * 0.5 + pos.getZ(i);
      const h = terrain.getHeightAt(wx, wz);
      pos.setY(i, h - 0.04); // slight offset below roads to prevent Z-fighting

      const reg = roads.getRegionAt(wx, wz);
      if (h < -0.5) {
        col.setHex(0x8e7f63); // seabed sand
      } else if (reg === 'downtown') {
        col.setHex(0x3a3e46); // urban concrete block base
      } else if (reg === 'industrial') {
        col.setHex(0x46484b); // gravel/yard
      } else if (reg === 'coastal') {
        col.setHex(h < 2.2 ? 0xc2b088 : 0x4e6644); // beach sand / coastal scrub
      } else if (reg === 'mountain') {
        col.setHex(h > 22 ? 0x6c7075 : h > 13 ? 0x46583e : 0x3b5232); // rock / pine
      } else {
        col.setHex(0x4c6238); // countryside fields
      }
      // Subtle brightness variation
      const v = 0.92 + ((Math.sin(wx * 0.08) * Math.cos(wz * 0.08)) * 0.08);
      colors[i * 3] = col.r * v;
      colors[i * 3 + 1] = col.g * v;
      colors[i * 3 + 2] = col.b * v;
    }

    geo.setAttribute('color', new THREE.BufferAttribute(colors, 3));
    geo.computeVertexNormals();
    const mesh = new THREE.Mesh(geo, materials.terrain);
    mesh.position.set(x0 + CHUNK_SIZE * 0.5, 0, z0 + CHUNK_SIZE * 0.5);
    mesh.receiveShadow = true;
    this.group.add(mesh);
  }

  private populateProps(
    x0: number,
    z0: number,
    roads: RoadNetwork,
    terrain: TerrainSystem,
    materials: WorldMaterials,
    collisions: CollisionSystem,
    rng: () => number
  ): void {
    const treeMatrices: THREE.Matrix4[] = [];
    const treeColors: THREE.Color[] = [];
    const trunkMatrices: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();

    const addBoxCollider = (x: number, z: number, w: number, d: number, kind = 'building') => {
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

    const addTree = (x: number, y: number, z: number, scale: number, tint: number) => {
      dummy.position.set(x, y + 1.8 * scale, z);
      dummy.rotation.set(0, rng() * Math.PI * 2, 0);
      dummy.scale.set(scale, scale, scale);
      dummy.updateMatrix();
      trunkMatrices.push(dummy.matrix.clone());

      dummy.position.set(x, y + 5.2 * scale, z);
      dummy.scale.set(scale * (0.9 + rng() * 0.25), scale * (0.95 + rng() * 0.3), scale * (0.9 + rng() * 0.25));
      dummy.updateMatrix();
      treeMatrices.push(dummy.matrix.clone());
      treeColors.push(new THREE.Color(tint));
    };

    if (this.region === 'downtown') {
      // Structured skyscraper city blocks inside the grid
      const step = 40;
      for (let lx = 20; lx < CHUNK_SIZE; lx += step) {
        for (let lz = 20; lz < CHUNK_SIZE; lz += step) {
          const wx = x0 + lx;
          const wz = z0 + lz;
          if (roads.isOnRoadOrShoulder(wx, wz, 14)) continue;
          // Skip central garage plaza
          if (Math.hypot(wx - 58, wz - 22) < 22) continue;

          const baseH = terrain.getHeightAt(wx, wz);
          const distCenter = Math.hypot(wx, wz);
          const isTall = distCenter < 160 && rng() > 0.28;
          const w = 18 + rng() * 14;
          const d = 18 + rng() * 14;
          const h = isTall ? 38 + rng() * 72 : 16 + rng() * 28;

          const mat = rng() > 0.38 ? materials.glassTower : materials.concreteBuilding;
          const bldg = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), mat);
          bldg.position.set(wx, baseH + h * 0.5, wz);
          bldg.castShadow = true;
          bldg.receiveShadow = true;
          this.group.add(bldg);

          // Rooftop mechanical crown / neon accent strip
          const roofH = 2 + rng() * 3.5;
          const roof = new THREE.Mesh(
            new THREE.BoxGeometry(w * 0.72, roofH, d * 0.72),
            materials.concrete
          );
          roof.position.set(wx, baseH + h + roofH * 0.5, wz);
          this.group.add(roof);

          if (isTall && rng() > 0.45) {
            const band = new THREE.Mesh(
              new THREE.BoxGeometry(w + 0.3, 0.7, d + 0.3),
              rng() > 0.5 ? materials.neonAmber : materials.neonCyan
            );
            band.position.set(wx, baseH + h - 2.2, wz);
            this.group.add(band);
          }

          addBoxCollider(wx, wz, w, d, 'building');
        }
      }
    } else if (this.region === 'industrial') {
      // Warehouses & stacked shipping containers
      for (let i = 0; i < 6; i++) {
        const wx = x0 + 18 + rng() * (CHUNK_SIZE - 36);
        const wz = z0 + 18 + rng() * (CHUNK_SIZE - 36);
        if (roads.isOnRoadOrShoulder(wx, wz, 16)) continue;
        if (Math.hypot(wx - 405, wz - 102) < 22) continue;

        const baseH = terrain.getHeightAt(wx, wz);
        if (baseH < -0.5) continue;

        if (rng() > 0.45) {
          const w = 22 + rng() * 18;
          const d = 14 + rng() * 12;
          const h = 9 + rng() * 7;
          const wh = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), materials.warehouse);
          wh.position.set(wx, baseH + h * 0.5, wz);
          wh.castShadow = true;
          wh.receiveShadow = true;
          this.group.add(wh);
          addBoxCollider(wx, wz, w, d, 'warehouse');
        } else {
          // Stacked shipping containers
          const cMats = [materials.containerRed, materials.containerBlue, materials.containerAmber];
          const stack = 1 + Math.floor(rng() * 3);
          const cw = 12;
          const cd = 4.2;
          const ch = 3.2;
          for (let s = 0; s < stack; s++) {
            const box = new THREE.Mesh(
              new THREE.BoxGeometry(cw, ch, cd),
              cMats[(i + s) % cMats.length]
            );
            box.position.set(wx, baseH + ch * 0.5 + s * ch, wz);
            box.castShadow = true;
            this.group.add(box);
          }
          addBoxCollider(wx, wz, cw, cd, 'container');
        }
      }
    } else if (this.region === 'coastal') {
      // Coastal rocks, palms/trees & seaside villas
      for (let i = 0; i < 12; i++) {
        const wx = x0 + 10 + rng() * (CHUNK_SIZE - 20);
        const wz = z0 + 10 + rng() * (CHUNK_SIZE - 20);
        const baseH = terrain.getHeightAt(wx, wz);
        if (baseH < 0.2 || roads.isOnRoadOrShoulder(wx, wz, 13)) continue;

        if (rng() > 0.78 && baseH > 2.0) {
          const w = 11 + rng() * 7;
          const d = 9 + rng() * 5;
          const h = 6 + rng() * 4;
          const villa = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), materials.concreteBuilding);
          villa.position.set(wx, baseH + h * 0.5, wz);
          villa.castShadow = true;
          this.group.add(villa);
          addBoxCollider(wx, wz, w, d, 'villa');
        } else if (rng() > 0.45) {
          const r = 3 + rng() * 6;
          const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), materials.rock);
          rock.position.set(wx, baseH + r * 0.35, wz);
          rock.scale.set(1.2, 0.75 + rng() * 0.4, 1);
          rock.rotation.set(rng() * 0.5, rng() * Math.PI, rng() * 0.5);
          this.group.add(rock);
        } else {
          addTree(wx, baseH, wz, 0.9 + rng() * 0.5, 0x3b6944);
        }
      }
    } else if (this.region === 'mountain') {
      // Dense alpine pines & rock formations
      for (let i = 0; i < 22; i++) {
        const wx = x0 + 8 + rng() * (CHUNK_SIZE - 16);
        const wz = z0 + 8 + rng() * (CHUNK_SIZE - 16);
        const baseH = terrain.getHeightAt(wx, wz);
        if (baseH < 0 || roads.isOnRoadOrShoulder(wx, wz, 12)) continue;

        if (rng() > 0.78) {
          const r = 4 + rng() * 7;
          const rock = new THREE.Mesh(new THREE.DodecahedronGeometry(r, 0), materials.rock);
          rock.position.set(wx, baseH + r * 0.3, wz);
          rock.scale.set(1.3, 0.9 + rng() * 0.5, 1.1);
          this.group.add(rock);
        } else {
          addTree(wx, baseH, wz, 0.9 + rng() * 0.65, rng() > 0.5 ? 0x26442c : 0x305232);
        }
      }
    } else {
      // Countryside farms, barns & scattered trees
      for (let i = 0; i < 16; i++) {
        const wx = x0 + 10 + rng() * (CHUNK_SIZE - 20);
        const wz = z0 + 10 + rng() * (CHUNK_SIZE - 20);
        const baseH = terrain.getHeightAt(wx, wz);
        if (baseH < 0.1 || roads.isOnRoadOrShoulder(wx, wz, 12)) continue;

        if (i === 0 && rng() > 0.35) {
          const w = 14;
          const d = 10;
          const h = 7;
          const barn = new THREE.Mesh(new THREE.BoxGeometry(w, h, d), materials.containerRed);
          barn.position.set(wx, baseH + h * 0.5, wz);
          barn.castShadow = true;
          this.group.add(barn);
          addBoxCollider(wx, wz, w, d, 'barn');
        } else {
          addTree(wx, baseH, wz, 0.85 + rng() * 0.5, rng() > 0.5 ? 0x456b32 : 0x56793b);
        }
      }
    }

    // Instanced trees for minimal draw calls
    if (treeMatrices.length > 0) {
      const trunkGeo = new THREE.CylinderGeometry(0.32, 0.5, 4.0, 6);
      const canopyGeo =
        this.region === 'mountain'
          ? new THREE.ConeGeometry(2.6, 7.2, 6)
          : new THREE.DodecahedronGeometry(2.8, 0);

      const trunkInst = new THREE.InstancedMesh(trunkGeo, materials.trunk, trunkMatrices.length);
      const canopyInst = new THREE.InstancedMesh(canopyGeo, materials.foliage, treeMatrices.length);
      canopyInst.castShadow = false;
      canopyInst.receiveShadow = true;

      for (let i = 0; i < treeMatrices.length; i++) {
        trunkInst.setMatrixAt(i, trunkMatrices[i]);
        canopyInst.setMatrixAt(i, treeMatrices[i]);
        canopyInst.setColorAt(i, treeColors[i]);
      }
      trunkInst.computeBoundingSphere();
      canopyInst.computeBoundingSphere();
      this.group.add(trunkInst, canopyInst);
    }
  }

  public dispose(collisions: CollisionSystem): void {
    for (const id of this.colliderIds) {
      collisions.removeStaticBox(id);
    }
    this.colliderIds = [];
    this.group.traverse((obj) => {
      if (obj instanceof THREE.Mesh || obj instanceof THREE.InstancedMesh) {
        obj.geometry.dispose();
      }
    });
  }
}
