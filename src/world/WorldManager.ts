import * as THREE from 'three';
import { CHUNK_SIZE, MAP_DEFS, QUALITY_PROFILES } from '../game/GameConfig';
import { MapId, QualityProfile } from '../game/types';
import { CollisionSystem } from '../physics/CollisionSystem';
import { ProceduralTexturePack } from '../utils/ProceduralTextures';
import { StaticMeshBatcher } from '../utils/StaticMeshMerger';
import { RaceEventDef } from '../racing/RaceEvent';
import { buildDowntownRouteDetail } from './DowntownDetail';
import { loadMapModelCatalog, MapModelCatalog } from './GltfMapLoader';
import { RoadNetwork, RoadSegment } from './RoadNetwork';
import { TerrainSystem } from './Terrain';
import {
  createSharedChunkGeometries,
  createWorldMaterials,
  SharedChunkGeometries,
  WorldChunk,
  WorldMaterials,
} from './WorldChunk';

export class WorldManager {
  public readonly mapId: MapId;
  private readonly maxChunkIndex: number;
  public readonly roads: RoadNetwork;
  public readonly terrain: TerrainSystem;
  public readonly materials: WorldMaterials;
  public readonly sharedGeos: SharedChunkGeometries;
  public readonly roadGroup = new THREE.Group();
  public readonly landmarkGroup = new THREE.Group();
  public readonly markerGroup = new THREE.Group();
  public readonly chunkGroup = new THREE.Group();

  private readonly chunks = new Map<string, WorldChunk>();
  private readonly collisions: CollisionSystem;
  private readonly textures: ProceduralTexturePack;
  private mapCatalog: MapModelCatalog | null = null;
  private viewDistanceChunks = 2;
  private keepExtraRing = 0;
  private streamFrame = 0;
  private lastPlayerChunkX = Number.NaN;
  private lastPlayerChunkZ = Number.NaN;
  private pendingCoords: Array<{ cx: number; cz: number; distSq: number }> = [];
  private markerRingMeshes: THREE.Mesh[] = [];
  private turbineRotors: THREE.Group[] = [];
  private lighthouseBeam: THREE.Group | null = null;
  private lighthouseBeamMat: THREE.MeshBasicMaterial | null = null;
  private boostPadMeshes: THREE.Mesh[] = [];
  private downtownLampBulbMat: THREE.MeshStandardMaterial | null = null;
  private upgradeDowntownTrees: ((cat: MapModelCatalog) => void) | null = null;
  private elapsed = 0;
  private disposed = false;
  private loadingModels = false;
  private landmarkMaterials: THREE.Material[] = [];

  constructor(
    scene: THREE.Scene,
    textures: ProceduralTexturePack,
    collisions: CollisionSystem,
    quality: QualityProfile,
    raceEvents: RaceEventDef[],
    mapId: MapId = 'apex-bay'
  ) {
    this.mapId = mapId;
    const mapDef = MAP_DEFS[mapId];
    this.maxChunkIndex = mapDef.maxChunkIndex;
    this.textures = textures;
    this.roads = new RoadNetwork(mapId);
    this.terrain = new TerrainSystem(this.roads, mapId);
    this.materials = createWorldMaterials(textures, mapId);
    this.sharedGeos = createSharedChunkGeometries();
    this.collisions = collisions;
    this.viewDistanceChunks = QUALITY_PROFILES[quality].viewDistanceChunks;
    this.keepExtraRing = quality === 'high' ? 1 : 0;

    this.buildRoadMeshes();
    if (mapId === 'apex-bay') {
      const dtRes = buildDowntownRouteDetail(this.roadGroup, this.roads, this.materials);
      this.boostPadMeshes = dtRes.padMeshes;
      this.downtownLampBulbMat = dtRes.lampBulbs;
      this.upgradeDowntownTrees = dtRes.upgradeTrees;
      this.buildLandmarks();
      this.buildInteractiveMarkers(raceEvents);
    } else {
      // Pure geographical maps: omit arcade boost pads & geometric landmark primitives
      this.buildInteractiveMarkers(raceEvents.filter((e) => e.region === 'mountain' || e.region === 'desert'));
    }

    scene.add(this.chunkGroup);
    scene.add(this.roadGroup);
    scene.add(this.landmarkGroup);
    scene.add(this.markerGroup);

    this.updateStreaming(mapDef.spawnX, mapDef.spawnZ, true);
  }

  public async loadRealMapModels(): Promise<void> {
    if (this.mapCatalog || this.loadingModels || this.disposed) return;
    this.loadingModels = true;
    let catalog: MapModelCatalog;
    try {
      catalog = await loadMapModelCatalog({
        rockMap: this.textures.rockCliffMap,
        glassMap: this.textures.buildingGlassMap,
        glassEmissive: this.textures.buildingGlassEmissive,
        terracottaMap: this.textures.terracottaTileMap,
        timberMap: this.textures.timberPlankMap,
        warehouseMap: this.textures.warehouseMap,
      });
    } finally {
      this.loadingModels = false;
    }
    if (this.disposed) {
      // Unmounted while GLBs were loading: don't resurrect a disposed world.
      catalog.dispose();
      return;
    }
    this.mapCatalog = catalog;
    this.upgradeDowntownTrees?.(this.mapCatalog);
    if (this.mapId === 'apex-bay') {
      this.buildLandmarks();
    }

    // Refresh initial chunks so every tree & building is real GLB geometry from Frame 1
    const existingKeys = Array.from(this.chunks.values()).map((c) => ({ cx: c.cx, cz: c.cz }));
    for (const chunk of this.chunks.values()) {
      this.chunkGroup.remove(chunk.group);
      chunk.dispose(this.collisions);
    }
    this.chunks.clear();
    for (const coord of existingKeys) {
      const chunk = new WorldChunk(
        coord.cx,
        coord.cz,
        this.roads,
        this.terrain,
        this.materials,
        this.sharedGeos,
        this.collisions,
        this.mapCatalog
      );
      this.chunks.set(chunk.key, chunk);
      this.chunkGroup.add(chunk.group);
    }
  }

  private buildRoadMeshes(): void {
    const batcher = new StaticMeshBatcher();
    const poleMatrices: THREE.Matrix4[] = [];
    const bulbMatrices: THREE.Matrix4[] = [];
    const chevronMatrices: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();

    for (const seg of this.roads.segments) {
      this.addRoadSegmentMesh(seg, batcher, poleMatrices, bulbMatrices, chevronMatrices, dummy);
    }

    const padGeo = new THREE.CylinderGeometry(12.2, 13.2, 0.92, 12);
    for (const node of this.roads.nodes.values()) {
      const isDirt = node.region === 'countryside' && node.id !== 'CS_S';
      batcher.add(
        padGeo,
        isDirt ? this.materials.dirtRoad : this.materials.asphalt,
        { x: node.x, y: node.y - 0.46, z: node.z },
        undefined,
        undefined,
        { receiveShadow: true }
      );
    }
    padGeo.dispose();

    batcher.buildInto(this.roadGroup);

    if (poleMatrices.length > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.14, 0.18, 8.2, 6);
      const bulbGeo = new THREE.BoxGeometry(0.85, 0.2, 0.35);
      const poleInst = new THREE.InstancedMesh(poleGeo, this.materials.lampPost, poleMatrices.length);
      const bulbInst = new THREE.InstancedMesh(bulbGeo, this.materials.lampBulb, bulbMatrices.length);
      for (let i = 0; i < poleMatrices.length; i++) {
        poleInst.setMatrixAt(i, poleMatrices[i]);
        bulbInst.setMatrixAt(i, bulbMatrices[i]);
      }
      poleInst.computeBoundingSphere();
      bulbInst.computeBoundingSphere();
      this.roadGroup.add(poleInst, bulbInst);
    }

    if (chevronMatrices.length > 0) {
      const chevGeo = new THREE.BoxGeometry(0.18, 1.05, 0.12);
      const chevInst = new THREE.InstancedMesh(chevGeo, this.materials.chevronRed, chevronMatrices.length);
      for (let i = 0; i < chevronMatrices.length; i++) {
        chevInst.setMatrixAt(i, chevronMatrices[i]);
      }
      chevInst.computeBoundingSphere();
      this.roadGroup.add(chevInst);
    }
  }

  private addRoadSegmentMesh(
    seg: RoadSegment,
    batcher: StaticMeshBatcher,
    poleMatrices: THREE.Matrix4[],
    bulbMatrices: THREE.Matrix4[],
    chevronMatrices: THREE.Matrix4[],
    dummy: THREE.Object3D
  ): void {
    const dx = seg.b.x - seg.a.x;
    const dy = seg.b.y - seg.a.y;
    const dz = seg.b.z - seg.a.z;
    const horizLen = Math.hypot(dx, dz);
    const fullLen = Math.hypot(horizLen, dy);
    const yaw = Math.atan2(dx, dz);
    const pitch = -Math.atan2(dy, horizLen);

    const geo = new THREE.BoxGeometry(seg.width, 0.96, fullLen + 4);
    const mat =
      seg.surface === 'dirt'
        ? this.materials.dirtRoad
        : seg.surface === 'bridge'
        ? this.materials.bridge
        : this.materials.asphalt;

    const uvAttr = geo.attributes.uv as THREE.BufferAttribute;
    const rep = Math.max(1, Math.round(fullLen / 18));
    for (let i = 0; i < uvAttr.count; i++) {
      uvAttr.setY(i, uvAttr.getY(i) * rep);
    }

    batcher.add(
      geo,
      mat,
      {
        x: (seg.a.x + seg.b.x) * 0.5,
        y: (seg.a.y + seg.b.y) * 0.5 - 0.48,
        z: (seg.a.z + seg.b.z) * 0.5,
      },
      { x: pitch, y: yaw, order: 'YXZ' },
      undefined,
      { receiveShadow: true }
    );
    geo.dispose();

    const nx = -dz / horizLen;
    const nz = dx / horizLen;

    if (seg.surface === 'bridge' || seg.region === 'mountain' || seg.region === 'coastal') {
      // Strada-style W-beam upper rail + lower kerb + closer posts
      const railGeo = new THREE.BoxGeometry(0.24, 0.36, fullLen);
      const kerbGeo = new THREE.BoxGeometry(0.55, 0.42, fullLen);
      for (const side of [-1, 1]) {
        const rx = (seg.a.x + seg.b.x) * 0.5 + nx * side * (seg.width * 0.5 + 0.45);
        const ry = (seg.a.y + seg.b.y) * 0.5;
        const rz = (seg.a.z + seg.b.z) * 0.5 + nz * side * (seg.width * 0.5 + 0.45);
        batcher.add(railGeo, this.materials.lampPost, { x: rx, y: ry + 0.72, z: rz }, { x: pitch, y: yaw, order: 'YXZ' });
        batcher.add(kerbGeo, this.materials.concrete, { x: rx, y: ry + 0.08, z: rz }, { x: pitch, y: yaw, order: 'YXZ' });
      }
      railGeo.dispose();
      kerbGeo.dispose();

      // Mossy fractured granite retaining wall backing steep mountain passes
      if (seg.region === 'mountain' && seg.surface !== 'bridge') {
        const wallGeo = new THREE.BoxGeometry(2.2, 7.5, fullLen);
        const wx = (seg.a.x + seg.b.x) * 0.5 + nx * (seg.width * 0.5 + 2.4);
        const wy = (seg.a.y + seg.b.y) * 0.5 + 2.6;
        const wz = (seg.a.z + seg.b.z) * 0.5 + nz * (seg.width * 0.5 + 2.4);
        batcher.add(wallGeo, this.materials.rock, { x: wx, y: wy, z: wz }, { x: pitch, y: yaw, order: 'YXZ' }, undefined, { receiveShadow: true });
        wallGeo.dispose();
      }

      const postCount = Math.max(4, Math.min(28, Math.floor(horizLen / 20)));
      for (let i = 1; i < postCount; i++) {
        const t = i / postCount;
        const px = seg.a.x + dx * t;
        const pz = seg.a.z + dz * t;
        for (const side of [-1, 1]) {
          const sx = px + nx * side * (seg.width * 0.5 + 0.6);
          const sz = pz + nz * side * (seg.width * 0.5 + 0.6);
          const groundY = Math.min(seg.a.y + dy * t, this.terrain.getHeightAt(sx, sz));
          dummy.position.set(sx, groundY + 0.45, sz);
          dummy.rotation.set(0, yaw, 0);
          dummy.scale.set(1, 1, 1);
          dummy.updateMatrix();
          chevronMatrices.push(dummy.matrix.clone());
        }
      }
    }

    if (seg.surface === 'bridge') {
      const pierCount = Math.max(2, Math.min(12, Math.floor(horizLen / 64)));
      for (let i = 1; i < pierCount; i++) {
        const t = i / pierCount;
        const bx = seg.a.x + dx * t;
        const bz = seg.a.z + dz * t;
        const deckY = seg.a.y + dy * t - 0.35;
        const bedY = Math.min(this.terrain.getHeightAt(bx, bz) - 2.0, -5.8);
        const pierH = Math.max(4, deckY - bedY);
        const pierGeo = new THREE.CylinderGeometry(1.5, 2.1, pierH, 8);
        batcher.add(pierGeo, this.materials.concrete, { x: bx, y: bedY + pierH * 0.5, z: bz });
        pierGeo.dispose();
      }
    }

    if (seg.hasLights && seg.region !== 'downtown') {
      const spacing = 36;
      const count = Math.floor(horizLen / spacing);
      for (let i = 1; i < count; i++) {
        const t = i / count;
        const side = i % 2 === 0 ? 1 : -1;
        const lx = seg.a.x + dx * t + nx * side * (seg.width * 0.5 + 1.4);
        const lz = seg.a.z + dz * t + nz * side * (seg.width * 0.5 + 1.4);
        const ly = Math.min(seg.a.y + dy * t, this.terrain.getHeightAt(lx, lz)) - 0.25;

        dummy.position.set(lx, ly + 4.1, lz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poleMatrices.push(dummy.matrix.clone());

        dummy.position.set(lx - nx * side * 0.7, ly + 8.05, lz - nz * side * 0.7);
        dummy.rotation.set(0, yaw, 0);
        dummy.updateMatrix();
        bulbMatrices.push(dummy.matrix.clone());
      }
    }
  }

  private clearLandmarkGroup(): void {
    this.turbineRotors = [];
    this.lighthouseBeam = null;
    this.lighthouseBeamMat = null;
    // buildLandmarks() runs twice (constructor + after GLB load); merely
    // detaching children leaked the first set's GPU geometries/materials.
    // Geometry dispose is safe for shared/cloned GLB geometry too: three
    // re-uploads from the retained attributes on next render. Shared world
    // materials are left alone; only landmark-owned materials are disposed.
    const geometries = new Set<THREE.BufferGeometry>();
    this.landmarkGroup.traverse((obj) => {
      const mesh = obj as THREE.Mesh;
      if (mesh.geometry) geometries.add(mesh.geometry);
    });
    geometries.forEach((g) => g.dispose());
    this.landmarkMaterials.forEach((m) => m.dispose());
    this.landmarkMaterials = [];
    this.landmarkGroup.clear();
  }

  private buildLandmarks(): void {
    this.clearLandmarkGroup();
    const batcher = new StaticMeshBatcher();
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72 });
    const cableMat = new THREE.MeshStandardMaterial({ color: 0x3a414d, metalness: 0.85, roughness: 0.35 });
    this.landmarkMaterials.push(whiteMat, cableMat);

    // 1. Cape Beacon Coastal Lighthouse at (540, 810) overlooking Golden Bay
    const lhX = 540;
    const lhZ = 810;
    const lhY = Math.max(4.0, this.terrain.getHeightAt(lhX, lhZ));
    if (this.mapCatalog?.lighthouseScene) {
      const lh = this.mapCatalog.lighthouseScene.clone(true);
      lh.position.set(lhX, lhY - 0.6, lhZ);
      lh.scale.setScalar(1.25);
      this.landmarkGroup.add(lh);
    }

    const beamPivot = new THREE.Group();
    beamPivot.position.set(lhX, lhY + 32.5, lhZ);
    const beamGeo = new THREE.ConeGeometry(18, 160, 12, 1, true);
    beamGeo.translate(0, -80, 0);
    beamGeo.rotateX(Math.PI / 2);
    this.lighthouseBeamMat = new THREE.MeshBasicMaterial({
      color: 0xfef08a,
      transparent: true,
      opacity: 0.14,
      side: THREE.DoubleSide,
      depthWrite: false,
      blending: THREE.AdditiveBlending,
    });
    this.landmarkMaterials.push(this.lighthouseBeamMat);
    const beamMesh = new THREE.Mesh(beamGeo, this.lighthouseBeamMat);
    beamPivot.add(beamMesh);
    this.landmarkGroup.add(beamPivot);
    this.lighthouseBeam = beamPivot;

    // 2. 700m Golden Bay Twin-Pylon Suspension Bridge (CO_S <-> CO_SW)
    const bridgeSeg = this.roads.segments.find((s) => s.id === 'CO_S_CO_SW');
    if (bridgeSeg) {
      const ax = bridgeSeg.a.x;
      const ay = bridgeSeg.a.y;
      const az = bridgeSeg.a.z;
      const bx = bridgeSeg.b.x;
      const by = bridgeSeg.b.y;
      const bz = bridgeSeg.b.z;
      const dx = bx - ax;
      const dy = by - ay;
      const dz = bz - az;
      const bYaw = Math.atan2(dx, dz);
      const nx = -dz / Math.hypot(dx, dz);
      const nz = dx / Math.hypot(dx, dz);

      const t1 = 0.3;
      const t2 = 0.7;
      const p1x = ax + dx * t1;
      const p1y = ay + dy * t1;
      const p1z = az + dz * t1;
      const p2x = ax + dx * t2;
      const p2y = ay + dy * t2;
      const p2z = az + dz * t2;

      const pylonScale = 1.45;
      if (this.mapCatalog?.bridgePylonScene) {
        for (const [px, py, pz] of [
          [p1x, p1y, p1z],
          [p2x, p2y, p2z],
        ]) {
          const pylon = this.mapCatalog.bridgePylonScene.clone(true);
          pylon.position.set(px, py, pz);
          pylon.rotation.y = bYaw;
          pylon.scale.setScalar(pylonScale);
          this.landmarkGroup.add(pylon);
        }
      }

      const towerH = 34.8 * pylonScale;
      const edgeOff = 12.2;
      const hangerGeo = new THREE.CylinderGeometry(0.11, 0.11, 1, 5);
      for (const side of [-1, 1]) {
        const sx = nx * side * edgeOff;
        const sz = nz * side * edgeOff;
        const midY = (p1y + p2y) * 0.5 + 11.5;
        const pts: THREE.Vector3[] = [
          new THREE.Vector3(ax + sx, ay + 1.5, az + sz),
          new THREE.Vector3((ax + p1x) * 0.5 + sx, (ay + p1y + towerH) * 0.44, (az + p1z) * 0.5 + sz),
          new THREE.Vector3(p1x + sx, p1y + towerH, p1z + sz),
          new THREE.Vector3((p1x + p2x) * 0.5 + sx, midY, (p1z + p2z) * 0.5 + sz),
          new THREE.Vector3(p2x + sx, p2y + towerH, p2z + sz),
          new THREE.Vector3((bx + p2x) * 0.5 + sx, (by + p2y + towerH) * 0.44, (bz + p2z) * 0.5 + sz),
          new THREE.Vector3(bx + sx, by + 1.5, bz + sz),
        ];
        const curve = new THREE.CatmullRomCurve3(pts);
        const tubeGeo = new THREE.TubeGeometry(curve, 44, 0.42, 6, false);
        batcher.add(tubeGeo, cableMat, { x: 0, y: 0, z: 0 });
        tubeGeo.dispose();

        for (let k = 1; k < 28; k++) {
          const u = k / 28;
          const pt = curve.getPointAt(u);
          const deckY = ay + dy * u + 0.5;
          const hLen = pt.y - deckY;
          if (hLen > 1.5) {
            batcher.add(
              hangerGeo,
              cableMat,
              { x: pt.x, y: deckY + hLen * 0.5, z: pt.z },
              undefined,
              { x: 1, y: hLen, z: 1 }
            );
          }
        }
      }
      hangerGeo.dispose();

      // Strada-inspired diagonal cable-stayed steel fan cables radiating from both bridge pylons
      const stayPairs: Array<[number, number, number, number]> = [
        [p1x, p1y, p1z, t1],
        [p2x, p2y, p2z, t2],
      ];
      for (const [px, py, pz, tBase] of stayPairs) {
        const anchorY = py + towerH * 0.86;
        for (const side of [-1, 1]) {
          const sx = nx * side * (edgeOff - 0.35);
          const sz = nz * side * (edgeOff - 0.35);
          for (const dir of [-1, 1]) {
            for (let s = 1; s <= 5; s++) {
              const tDeck = tBase + dir * s * 0.042;
              if (tDeck <= 0.03 || tDeck >= 0.97) continue;
              const startPt = new THREE.Vector3(px + sx, anchorY - s * 1.9, pz + sz);
              const endPt = new THREE.Vector3(
                ax + dx * tDeck + sx,
                ay + dy * tDeck + 1.1,
                az + dz * tDeck + sz
              );
              const stayCurve = new THREE.LineCurve3(startPt, endPt);
              const stayGeo = new THREE.TubeGeometry(stayCurve, 1, 0.11, 4, false);
              batcher.add(stayGeo, cableMat, { x: 0, y: 0, z: 0 });
              stayGeo.dispose();
            }
          }
        }
      }
    }

    // 3. Industrial Deepwater Port Wharf, Container Gantry Cranes & Moored Ocean Freighter GLB
    const wharfGeo = new THREE.BoxGeometry(110, 4.5, 160);
    batcher.add(wharfGeo, this.materials.concrete, { x: 1020, y: -1.4, z: 360 }, undefined, undefined, {
      receiveShadow: true,
    });
    wharfGeo.dispose();

    if (this.mapCatalog?.harborCraneScene) {
      for (const [cx, cz, ry] of [
        [1055, 305, -Math.PI * 0.5],
        [1055, 365, -Math.PI * 0.5],
        [1055, 425, -Math.PI * 0.5],
      ]) {
        const crane = this.mapCatalog.harborCraneScene.clone(true);
        crane.position.set(cx, 0.85, cz);
        crane.rotation.y = ry;
        this.landmarkGroup.add(crane);
      }
    }

    if (this.mapCatalog?.cargoShipScene) {
      for (const [sx, sz, sry] of [
        [1135, 345, 0],
        [1190, 560, 0.25],
      ]) {
        const ship = this.mapCatalog.cargoShipScene.clone(true);
        ship.position.set(sx, -1.6, sz);
        ship.rotation.y = sry;
        this.landmarkGroup.add(ship);
      }
    }

    // 4. Monumental Hydroelectric Arch Dam across Alpine Reservoir Gorge (x=500, z=-830)
    if (this.mapCatalog?.damScene) {
      const dam = this.mapCatalog.damScene.clone(true);
      dam.position.set(500, -14.2, -830);
      this.landmarkGroup.add(dam);
    }

    // 5. Roadside Service & Fuel Plazas across all 5 regions
    if (this.mapCatalog?.servicePlazaScene) {
      const plazas: Array<[number, number, number]> = [
        [-138, -28, Math.PI / 2],
        [-550, 695, 0.1],
        [-640, -375, -0.35],
        [840, 145, 0],
        [330, -805, 0.2],
      ];
      for (const [px, pz, ry] of plazas) {
        const py = this.terrain.getHeightAt(px, pz);
        const plaza = this.mapCatalog.servicePlazaScene.clone(true);
        plaza.position.set(px, py - 0.1, pz);
        plaza.rotation.y = ry;
        this.landmarkGroup.add(plaza);
      }
    }

    // 6. Wind Turbine Ridges (Countryside & Coastal Bluffs)
    const turbineCoords: Array<[number, number]> = [
      [-740, -180],
      [-830, -120],
      [-910, -210],
      [-690, 480],
      [-790, 530],
      [-880, 460],
    ];
    const poleGeo = new THREE.CylinderGeometry(0.75, 1.55, 42, 8);
    const bladeGeo = new THREE.BoxGeometry(1.25, 17, 0.35);
    for (const [tx, tz] of turbineCoords) {
      const ty = this.terrain.getHeightAt(tx, tz);
      batcher.add(poleGeo, this.materials.steelLight, { x: tx, y: ty + 21, z: tz });
      const rotor = new THREE.Group();
      rotor.position.set(tx, ty + 42, tz + 1.6);
      for (let b = 0; b < 3; b++) {
        const pivot = new THREE.Group();
        pivot.rotation.z = (b / 3) * Math.PI * 2;
        const blade = new THREE.Mesh(bladeGeo, whiteMat);
        blade.position.y = 8.5;
        pivot.add(blade);
        rotor.add(pivot);
      }
      this.landmarkGroup.add(rotor);
      this.turbineRotors.push(rotor);
    }
    poleGeo.dispose();

    // 7. Arched Alpine Stone Tunnel Portals on high mountain climbs
    for (const seg of this.roads.segments) {
      if (seg.region !== 'mountain' || seg.surface === 'bridge') continue;
      const avgY = (seg.a.y + seg.b.y) * 0.5;
      const len = Math.hypot(seg.b.x - seg.a.x, seg.b.z - seg.a.z);
      if (avgY < 20 || len < 140) continue;

      const mx = (seg.a.x + seg.b.x) * 0.5;
      const mz = (seg.a.z + seg.b.z) * 0.5;
      const yaw = Math.atan2(seg.b.x - seg.a.x, seg.b.z - seg.a.z);
      const halfSpan = seg.width * 0.5 + 1.8;
      const archH = 7.8;

      const portalShape = new THREE.Shape();
      portalShape.moveTo(-halfSpan - 3.0, -2.5);
      portalShape.lineTo(halfSpan + 3.0, -2.5);
      portalShape.lineTo(halfSpan + 2.5, archH + 2.5);
      portalShape.lineTo(-halfSpan - 2.5, archH + 2.5);
      portalShape.closePath();

      const hole = new THREE.Path();
      hole.moveTo(-halfSpan, -2.5);
      hole.lineTo(-halfSpan, archH * 0.45);
      hole.absarc(0, archH * 0.45, halfSpan, Math.PI, 0, true);
      hole.lineTo(halfSpan, -2.5);
      hole.closePath();
      portalShape.holes.push(hole);

      // Strada-style alpine gallery tunnel (44m) with overhead LED ceiling strips,
      // green emergency exit alcove frame, and amber kerb reflectors.
      const tunnelDepth = 44;
      const tunnelGeo = new THREE.ExtrudeGeometry(portalShape, {
        depth: tunnelDepth,
        bevelEnabled: true,
        bevelSegments: 2,
        bevelSize: 0.28,
        bevelThickness: 0.28,
      });
      tunnelGeo.translate(0, 0, -tunnelDepth * 0.5);
      batcher.add(tunnelGeo, this.materials.rock, { x: mx, y: avgY, z: mz }, { y: yaw }, undefined, {
        receiveShadow: true,
      });
      tunnelGeo.dispose();

      const cosY = Math.cos(yaw);
      const sinY = Math.sin(yaw);

      // Overhead cool-daylight LED banks along tunnel crown
      const ledMat = this.materials.lampBulb;
      const ledGeo = new THREE.BoxGeometry(0.7, 0.16, 4.2);
      for (let zOff = -16; zOff <= 16; zOff += 8) {
        batcher.add(
          ledGeo,
          ledMat,
          { x: mx + sinY * zOff, y: avgY + archH + 0.95, z: mz + cosY * zOff },
          { y: yaw }
        );
      }
      ledGeo.dispose();

      // Portal crown safety strip (amber) at both tunnel mouths
      const portalStripGeo = new THREE.BoxGeometry(halfSpan * 1.4, 0.22, 0.35);
      for (const endSign of [-1, 1]) {
        const ez = endSign * (tunnelDepth * 0.5 - 0.6);
        batcher.add(
          portalStripGeo,
          this.materials.neonAmber,
          { x: mx + sinY * ez, y: avgY + archH + 1.15, z: mz + cosY * ez },
          { y: yaw }
        );
      }
      portalStripGeo.dispose();

      // Green emergency exit alcove sign panel on the right inner wall
      const exitMat = this.materials.neonCyan;
      const exitGeo = new THREE.BoxGeometry(0.22, 1.35, 2.6);
      const sideX = halfSpan - 0.22;
      batcher.add(
        exitGeo,
        exitMat,
        { x: mx + cosY * sideX, y: avgY + 2.2, z: mz - sinY * sideX },
        { y: yaw }
      );
      exitGeo.dispose();

      // Amber kerb reflector markers lining both sides inside the tunnel
      const kerbGeo = new THREE.BoxGeometry(0.28, 0.45, 0.65);
      for (let zOff = -18; zOff <= 18; zOff += 6) {
        for (const side of [-1, 1]) {
          const sx = side * (halfSpan - 0.35);
          batcher.add(
            kerbGeo,
            this.materials.neonAmber,
            { x: mx + cosY * sx + sinY * zOff, y: avgY + 0.42, z: mz - sinY * sx + cosY * zOff },
            { y: yaw }
          );
        }
      }
      kerbGeo.dispose();
    }

    // 8. Dense Roadside Alpine & Coastal Forest Framing (Strada corridor framing, batched)
    const pineTrunkGeo = new THREE.CylinderGeometry(0.28, 0.42, 4.2, 6);
    const pineLowGeo = new THREE.ConeGeometry(3.4, 7.2, 7);
    const pineMidGeo = new THREE.ConeGeometry(2.5, 5.8, 7);
    const pineMat = new THREE.MeshStandardMaterial({ color: 0x1e3a24, roughness: 0.92, metalness: 0.0 });
    const pineDarkMat = new THREE.MeshStandardMaterial({ color: 0x162b1b, roughness: 0.94, metalness: 0.0 });
    this.landmarkMaterials.push(pineMat, pineDarkMat);

    for (let si = 0; si < this.roads.segments.length; si++) {
      const seg = this.roads.segments[si];
      if (seg.surface === 'bridge' || seg.region === 'downtown' || seg.region === 'futuristic' || seg.region === 'desert') continue;
      const dx = seg.b.x - seg.a.x;
      const dz = seg.b.z - seg.a.z;
      const hLen = Math.hypot(dx, dz);
      if (hLen < 40) continue;
      const nx = -dz / hLen;
      const nz = dx / hLen;
      const treeSteps = Math.max(3, Math.min(18, Math.floor(hLen / 28)));
      for (let i = 1; i < treeSteps; i++) {
        const t = i / treeSteps;
        for (const side of [-1, 1]) {
          // Deterministic scatter so layouts are stable across reloads
          const seed = (si * 73 + i * 31 + (side > 0 ? 11 : 23)) % 100;
          const off = seg.width * 0.5 + 8.5 + (seed % 9);
          const tx = seg.a.x + dx * t + nx * side * off;
          const tz = seg.a.z + dz * t + nz * side * off;
          const ty = this.terrain.getHeightAt(tx, tz);
          if (ty < 0.8) continue;
          const s = 0.85 + (seed % 45) * 0.014;
          batcher.add(pineTrunkGeo, this.materials.trunk, { x: tx, y: ty + 2.0 * s, z: tz }, undefined, { x: s, y: s, z: s });
          batcher.add(pineLowGeo, pineMat, { x: tx, y: ty + 5.8 * s, z: tz }, { y: seed * 0.1 }, { x: s, y: s, z: s });
          batcher.add(pineMidGeo, pineDarkMat, { x: tx, y: ty + 9.2 * s, z: tz }, { y: seed * 0.2 }, { x: s, y: s, z: s });
        }
      }
    }
    pineTrunkGeo.dispose();
    pineLowGeo.dispose();
    pineMidGeo.dispose();

    // 9. Nova Futuristic Sector Megastructure Arches & Neon Monoliths (4x4 km NE)
    const archTorusGeo = new THREE.TorusGeometry(15.5, 0.9, 8, 28, Math.PI);
    const monoGeo = new THREE.BoxGeometry(10, 62, 10);
    for (const seg of this.roads.segments) {
      if (seg.region !== 'futuristic') continue;
      const mx = (seg.a.x + seg.b.x) * 0.5;
      const my = (seg.a.y + seg.b.y) * 0.5;
      const mz = (seg.a.z + seg.b.z) * 0.5;
      const yaw = Math.atan2(seg.b.x - seg.a.x, seg.b.z - seg.a.z);
      batcher.add(archTorusGeo, this.materials.neonCyan, { x: mx, y: my, z: mz }, { y: yaw });
      const nx = -Math.cos(yaw);
      const nz = Math.sin(yaw);
      batcher.add(monoGeo, this.materials.glassTower, { x: mx + nx * 28, y: my + 28, z: mz + nz * 28 }, { y: yaw });
      batcher.add(monoGeo, this.materials.glassTower, { x: mx - nx * 28, y: my + 28, z: mz - nz * 28 }, { y: yaw });
    }
    archTorusGeo.dispose();
    monoGeo.dispose();

    // 10. Sunscorch Desert Sandstone Canyon Arches & Terracotta Mesas (4x4 km NW)
    const sandMat = new THREE.MeshStandardMaterial({ color: 0xb86f3d, roughness: 0.94, metalness: 0.0 });
    this.landmarkMaterials.push(sandMat);
    const canyonArchGeo = new THREE.TorusGeometry(16, 3.2, 8, 20, Math.PI);
    const mesaBlockGeo = new THREE.CylinderGeometry(14, 24, 26, 7);
    for (const seg of this.roads.segments) {
      if (seg.region !== 'desert') continue;
      const mx = (seg.a.x + seg.b.x) * 0.5;
      const my = (seg.a.y + seg.b.y) * 0.5;
      const mz = (seg.a.z + seg.b.z) * 0.5;
      const yaw = Math.atan2(seg.b.x - seg.a.x, seg.b.z - seg.a.z);
      batcher.add(canyonArchGeo, sandMat, { x: mx, y: my - 1.5, z: mz }, { y: yaw }, undefined, { receiveShadow: true });
      const nx = -Math.cos(yaw);
      const nz = Math.sin(yaw);
      batcher.add(mesaBlockGeo, sandMat, { x: mx + nx * 42, y: my + 10, z: mz + nz * 42 }, { y: yaw * 0.5 }, undefined, { receiveShadow: true });
    }
    canyonArchGeo.dispose();
    mesaBlockGeo.dispose();

    batcher.buildInto(this.landmarkGroup);
  }

  private buildInteractiveMarkers(raceEvents: RaceEventDef[]): void {
    const markerBatcher = new StaticMeshBatcher();
    const archGeo = new THREE.BoxGeometry(9.6, 0.72, 1.4);
    const legGeo = new THREE.BoxGeometry(0.45, 5.8, 0.65);
    const gRingGeo = new THREE.RingGeometry(4.2, 5.1, 24);
    gRingGeo.rotateX(-Math.PI / 2);
    const gRingMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const evRingGeo = new THREE.RingGeometry(4.8, 5.9, 24);
    evRingGeo.rotateX(-Math.PI / 2);
    const evRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.82,
    });
    const pillarGeo = new THREE.CylinderGeometry(0.22, 0.55, 26, 8, 1, true);
    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.22,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    for (const g of this.roads.garages) {
      const y = this.terrain.getHeightAt(g.x, g.z);
      const ring = new THREE.Mesh(gRingGeo, gRingMat);
      ring.position.set(g.x, y + 0.08, g.z);
      this.markerGroup.add(ring);
      this.markerRingMeshes.push(ring);

      markerBatcher.add(archGeo, this.materials.neonCyan, { x: g.x, y: y + 5.2, z: g.z });
      for (const s of [-1, 1]) {
        markerBatcher.add(legGeo, this.materials.concrete, { x: g.x + s * 4.55, y: y + 2.4, z: g.z });
      }
    }

    for (const ev of raceEvents) {
      const start = ev.waypoints[0];
      const y = this.terrain.getHeightAt(start.x, start.z);
      const ring = new THREE.Mesh(evRingGeo, evRingMat);
      ring.position.set(start.x, y + 0.16, start.z);
      this.markerGroup.add(ring);
      this.markerRingMeshes.push(ring);

      markerBatcher.add(pillarGeo, pillarMat, { x: start.x, y: y + 13, z: start.z });
    }

    archGeo.dispose();
    legGeo.dispose();
    pillarGeo.dispose();
    markerBatcher.buildInto(this.markerGroup);
  }

  public applyQuality(quality: QualityProfile, playerX: number, playerZ: number): void {
    this.viewDistanceChunks = QUALITY_PROFILES[quality].viewDistanceChunks;
    this.keepExtraRing = quality === 'high' ? 1 : 0;
    this.lastPlayerChunkX = Number.NaN;
    this.updateStreaming(playerX, playerZ, false);
  }

  public updateStreaming(playerX: number, playerZ: number, syncAll = false): void {
    if (this.disposed) return;
    const pcx = Math.floor(playerX / CHUNK_SIZE);
    const pcz = Math.floor(playerZ / CHUNK_SIZE);

    if (pcx !== this.lastPlayerChunkX || pcz !== this.lastPlayerChunkZ) {
      this.lastPlayerChunkX = pcx;
      this.lastPlayerChunkZ = pcz;

      const needed = new Set<string>();
      const queue: Array<{ cx: number; cz: number; distSq: number }> = [];
      const r = this.viewDistanceChunks;

      for (let dx = -r; dx <= r; dx++) {
        for (let dz = -r; dz <= r; dz++) {
          const cx = pcx + dx;
          const cz = pcz + dz;
          if (Math.abs(cx) > this.maxChunkIndex || Math.abs(cz) > this.maxChunkIndex) continue;
          const key = `${cx},${cz}`;
          needed.add(key);
          if (!this.chunks.has(key)) {
            queue.push({ cx, cz, distSq: dx * dx + dz * dz });
          }
        }
      }

      for (const [key, chunk] of this.chunks.entries()) {
        // Phase 4 hysteresis: keep one ring beyond build radius so
        // crossing a chunk boundary back/forth doesn't dispose+rebuild
        // the same chunks every crossing (streaming thrash / hitches).
        const [kx, kz] = key.split(',').map(Number);
        const keep =
          Math.abs(kx - pcx) <= r + this.keepExtraRing &&
          Math.abs(kz - pcz) <= r + this.keepExtraRing;
        if (!needed.has(key) && !keep) {
          this.chunkGroup.remove(chunk.group);
          chunk.dispose(this.collisions);
          this.chunks.delete(key);
        }
      }

      queue.sort((a, b) => a.distSq - b.distSq);
      this.pendingCoords = queue;
    }

    this.streamFrame++;
    const budget = syncAll
      ? this.pendingCoords.length
      : this.keepExtraRing === 0 && this.streamFrame % 2 === 0
        ? 0
        : 1;
    let built = 0;
    while (built < budget && this.pendingCoords.length > 0) {
      const next = this.pendingCoords.shift()!;
      const key = `${next.cx},${next.cz}`;
      if (this.chunks.has(key)) continue;
      const chunk = new WorldChunk(
        next.cx,
        next.cz,
        this.roads,
        this.terrain,
        this.materials,
        this.sharedGeos,
        this.collisions,
        this.mapCatalog
      );
      this.chunks.set(key, chunk);
      this.chunkGroup.add(chunk.group);
      built++;
    }
  }

  public updateVisuals(dt: number, nightFactor: number, roadWetness: number): void {
    this.elapsed += dt;
    this.materials.glassTower.emissiveIntensity = 0.08 + nightFactor * 1.05;
    this.materials.concreteBuilding.emissiveIntensity = 0.05 + nightFactor * 0.85;
    this.materials.lampBulb.emissiveIntensity = 0.2 + nightFactor * 2.8;
    if (this.downtownLampBulbMat) {
      this.downtownLampBulbMat.emissiveIntensity = 0.35 + nightFactor * 3.0;
    }

    // Strada-inspired wet reflective road response: sharp specular sheen when rain hits
    this.materials.asphalt.roughness = 0.92 - roadWetness * 0.72; // 0.92 dry -> 0.20 soaked
    this.materials.asphalt.metalness = roadWetness * 0.28;
    this.materials.asphalt.envMapIntensity = 0.85 + roadWetness * 1.35;
    this.materials.bridge.roughness = 0.88 - roadWetness * 0.66; // 0.88 dry -> 0.22 soaked
    this.materials.bridge.metalness = 0.02 + roadWetness * 0.24;
    this.materials.bridge.envMapIntensity = 0.9 + roadWetness * 1.25;

    const padPulse = 0.55 + Math.sin(this.elapsed * 4.5) * 0.2;
    for (let i = 0; i < this.boostPadMeshes.length; i++) {
      const m = this.boostPadMeshes[i].material as THREE.MeshBasicMaterial;
      m.opacity = padPulse;
    }

    const s = 1 + Math.sin(this.elapsed * 2.5) * 0.07;
    for (const m of this.markerRingMeshes) {
      m.scale.set(s, s, 1);
    }
    for (let i = 0; i < this.turbineRotors.length; i++) {
      this.turbineRotors[i].rotation.z -= dt * (0.9 + (i % 2) * 0.2);
    }
    if (this.lighthouseBeam && this.lighthouseBeamMat) {
      this.lighthouseBeam.rotation.y += dt * 0.65;
      this.lighthouseBeamMat.opacity = 0.04 + nightFactor * 0.22;
    }
  }

  public dispose(): void {
    if (this.disposed) return;
    this.disposed = true;
    for (const chunk of this.chunks.values()) {
      chunk.dispose(this.collisions);
    }
    this.chunks.clear();
    this.pendingCoords = [];
    // Roads / landmarks / markers and the shared world materials were
    // never freed, so every mount/unmount leaked their GPU resources.
    for (const group of [this.roadGroup, this.landmarkGroup, this.markerGroup, this.chunkGroup]) {
      const geometries = new Set<THREE.BufferGeometry>();
      const materials = new Set<THREE.Material>();
      group.traverse((obj) => {
        const mesh = obj as THREE.Mesh;
        if (mesh.geometry) geometries.add(mesh.geometry);
        const mat = mesh.material as THREE.Material | THREE.Material[] | undefined;
        if (Array.isArray(mat)) mat.forEach((m) => materials.add(m));
        else if (mat) materials.add(mat);
      });
      geometries.forEach((g) => g.dispose());
      materials.forEach((m) => m.dispose());
      group.clear();
      group.removeFromParent();
    }
    Object.values(this.materials).forEach((m) => m.dispose());
    this.landmarkMaterials.forEach((m) => m.dispose());
    this.landmarkMaterials = [];
    this.markerRingMeshes = [];
    this.turbineRotors = [];
    this.boostPadMeshes = [];
    this.mapCatalog?.dispose();
    this.mapCatalog = null;
    this.sharedGeos.dispose();
  }
}
