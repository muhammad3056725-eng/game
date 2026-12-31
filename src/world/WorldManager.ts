import * as THREE from 'three';
import { CHUNK_SIZE, QUALITY_PROFILES } from '../game/GameConfig';
import { QualityProfile } from '../game/types';
import { CollisionSystem } from '../physics/CollisionSystem';
import { ProceduralTexturePack } from '../utils/ProceduralTextures';
import { StaticMeshBatcher } from '../utils/StaticMeshMerger';
import { RaceEventDef } from '../racing/RaceEvent';
import { buildDowntownRouteDetail } from './DowntownDetail';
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
  public readonly roads: RoadNetwork;
  public readonly terrain: TerrainSystem;
  public readonly materials: WorldMaterials;
  public readonly sharedGeos: SharedChunkGeometries;
  public readonly roadGroup = new THREE.Group();
  public readonly markerGroup = new THREE.Group();
  public readonly chunkGroup = new THREE.Group();

  private readonly chunks = new Map<string, WorldChunk>();
  private readonly collisions: CollisionSystem;
  private viewDistanceChunks = 3;
  private lastPlayerChunkX = Number.NaN;
  private lastPlayerChunkZ = Number.NaN;
  private pendingCoords: Array<{ cx: number; cz: number; distSq: number }> = [];
  private markerRingMeshes: THREE.Mesh[] = [];
  private turbineRotors: THREE.Group[] = [];
  private boostPadMeshes: THREE.Mesh[] = [];
  private downtownLampBulbMat: THREE.MeshStandardMaterial | null = null;
  private elapsed = 0;

  constructor(
    scene: THREE.Scene,
    textures: ProceduralTexturePack,
    collisions: CollisionSystem,
    quality: QualityProfile,
    raceEvents: RaceEventDef[]
  ) {
    this.roads = new RoadNetwork();
    this.terrain = new TerrainSystem(this.roads);
    this.materials = createWorldMaterials(textures);
    this.sharedGeos = createSharedChunkGeometries();
    this.collisions = collisions;
    this.viewDistanceChunks = QUALITY_PROFILES[quality].viewDistanceChunks;

    this.buildRoadMeshes();
    const dtRes = buildDowntownRouteDetail(this.roadGroup, this.roads, this.materials);
    this.boostPadMeshes = dtRes.padMeshes;
    this.downtownLampBulbMat = dtRes.lampBulbs;
    this.buildLandmarks();
    this.buildInteractiveMarkers(raceEvents);

    scene.add(this.chunkGroup);
    scene.add(this.roadGroup);
    scene.add(this.markerGroup);

    // Build inner immediate chunks synchronously so first frame is lush & full!
    this.updateStreaming(0, 0, true);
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

    // Deep intersection pads so sloped edges never float above terrain
    const padGeo = new THREE.CylinderGeometry(11.6, 12.6, 0.92, 14);
    for (const node of this.roads.nodes.values()) {
      const isDirt = node.region === 'countryside' && node.id !== 'CS_S';
      batcher.add(
        padGeo,
        isDirt ? this.materials.dirtRoad : this.materials.asphalt,
        { x: node.x, y: node.y - 0.45, z: node.z },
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

    // Reflective red/white roadside delineator posts on mountain & coastal roads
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

    const geo = new THREE.BoxGeometry(seg.width, 0.92, fullLen + 4);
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
        y: (seg.a.y + seg.b.y) * 0.5 - 0.44,
        z: (seg.a.z + seg.b.z) * 0.5,
      },
      { x: pitch, y: yaw, order: 'YXZ' },
      undefined,
      { receiveShadow: true }
    );
    geo.dispose();

    const nx = -dz / horizLen;
    const nz = dx / horizLen;

    // Metal/concrete guardrails & red delineator posts on bridges, coastal, and alpine roads
    if (seg.surface === 'bridge' || seg.region === 'mountain' || seg.region === 'coastal') {
      const railGeo = new THREE.BoxGeometry(0.4, 1.35, fullLen);
      for (const side of [-1, 1]) {
        batcher.add(
          railGeo,
          this.materials.concrete,
          {
            x: (seg.a.x + seg.b.x) * 0.5 + nx * side * (seg.width * 0.5 + 0.35),
            y: (seg.a.y + seg.b.y) * 0.5 + 0.14,
            z: (seg.a.z + seg.b.z) * 0.5 + nz * side * (seg.width * 0.5 + 0.35),
          },
          { x: pitch, y: yaw, order: 'YXZ' }
        );
      }
      railGeo.dispose();

      const postCount = Math.max(3, Math.floor(horizLen / 22));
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
      const pierCount = Math.max(2, Math.floor(horizLen / 46));
      for (let i = 1; i < pierCount; i++) {
        const t = i / pierCount;
        const bx = seg.a.x + dx * t;
        const bz = seg.a.z + dz * t;
        const deckY = seg.a.y + dy * t - 0.35;
        const bedY = Math.min(this.terrain.getHeightAt(bx, bz) - 2.0, -5.5);
        const pierH = Math.max(4, deckY - bedY);
        const pierGeo = new THREE.CylinderGeometry(1.4, 1.85, pierH, 8);
        batcher.add(pierGeo, this.materials.concrete, { x: bx, y: bedY + pierH * 0.5, z: bz });
        pierGeo.dispose();
      }
    }

    // Downtown uses its own upgraded dual-arm boulevard lamps in DowntownDetail.ts
    if (seg.hasLights && seg.region !== 'downtown') {
      const spacing = 46;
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

  private buildLandmarks(): void {
    const batcher = new StaticMeshBatcher();
    const whiteMat = new THREE.MeshStandardMaterial({ color: 0xf1f5f9, roughness: 0.72 });
    const redMat = new THREE.MeshStandardMaterial({ color: 0xb91c1c, roughness: 0.65 });
    const lanternMat = new THREE.MeshBasicMaterial({ color: 0xfef08a });

    // 1. Iconic Coastal Lighthouse overlooking the southern bay
    const lhX = 210;
    const lhZ = 345;
    const lhY = Math.max(2.0, this.terrain.getHeightAt(lhX, lhZ));
    const towerGeo = new THREE.CylinderGeometry(2.6, 4.4, 24, 14);
    const stripeGeo = new THREE.CylinderGeometry(3.2, 3.6, 4.8, 14);
    const lanternGeo = new THREE.CylinderGeometry(2.2, 2.2, 3.2, 12);
    const capGeo = new THREE.ConeGeometry(2.8, 3.2, 12);
    batcher.add(towerGeo, whiteMat, { x: lhX, y: lhY + 12, z: lhZ });
    batcher.add(stripeGeo, redMat, { x: lhX, y: lhY + 14, z: lhZ });
    batcher.add(lanternGeo, lanternMat, { x: lhX, y: lhY + 25.4, z: lhZ });
    batcher.add(capGeo, redMat, { x: lhX, y: lhY + 28.4, z: lhZ });
    towerGeo.dispose();
    stripeGeo.dispose();
    lanternGeo.dispose();
    capGeo.dispose();

    // 2. Rotating Alpine & Countryside Wind Turbines (poles batched, rotors kept separate for animation)
    const turbineCoords: Array<[number, number]> = [
      [-340, -140],
      [-385, -90],
      [-430, -155],
      [-285, 220],
      [-345, 250],
    ];
    const poleGeo = new THREE.CylinderGeometry(0.65, 1.35, 34, 8);
    const bladeGeo = new THREE.BoxGeometry(1.1, 14, 0.3);
    for (const [tx, tz] of turbineCoords) {
      const ty = this.terrain.getHeightAt(tx, tz);
      batcher.add(poleGeo, this.materials.steelLight, { x: tx, y: ty + 17, z: tz });
      const rotor = new THREE.Group();
      rotor.position.set(tx, ty + 34, tz + 1.4);
      for (let b = 0; b < 3; b++) {
        const pivot = new THREE.Group();
        pivot.rotation.z = (b / 3) * Math.PI * 2;
        const blade = new THREE.Mesh(bladeGeo, whiteMat);
        blade.position.y = 7;
        pivot.add(blade);
        rotor.add(pivot);
      }
      this.roadGroup.add(rotor);
      this.turbineRotors.push(rotor);
    }
    poleGeo.dispose();

    // 3. Scenic Alpine Stone Tunnel / Arch Portals along elevated mountain pass roads (batched!)
    const unitBox = new THREE.BoxGeometry(1, 1, 1);
    const parentObj = new THREE.Object3D();
    const localObj = new THREE.Object3D();
    const combinedMat = new THREE.Matrix4();
    for (const seg of this.roads.segments) {
      if (seg.region !== 'mountain') continue;
      const avgY = (seg.a.y + seg.b.y) * 0.5;
      const len = Math.hypot(seg.b.x - seg.a.x, seg.b.z - seg.a.z);
      if (avgY < 10 || len < 70) continue;

      const mx = (seg.a.x + seg.b.x) * 0.5;
      const mz = (seg.a.z + seg.b.z) * 0.5;
      const yaw = Math.atan2(seg.b.x - seg.a.x, seg.b.z - seg.a.z);
      const span = seg.width + 2.4;

      parentObj.position.set(mx, avgY, mz);
      parentObj.rotation.set(0, yaw, 0);
      parentObj.scale.set(1, 1, 1);
      parentObj.updateMatrix();

      localObj.position.set(0, 7.4, 0);
      localObj.rotation.set(0, 0, 0);
      localObj.scale.set(span, 2.8, 12);
      localObj.updateMatrix();
      combinedMat.multiplyMatrices(parentObj.matrix, localObj.matrix);
      batcher.addMatrix(unitBox, this.materials.concrete, combinedMat);

      for (const s of [-1, 1]) {
        localObj.position.set(s * (span * 0.5 - 0.9), 1.9, 0);
        localObj.scale.set(1.8, 11.4, 12);
        localObj.updateMatrix();
        combinedMat.multiplyMatrices(parentObj.matrix, localObj.matrix);
        batcher.addMatrix(unitBox, this.materials.concrete, combinedMat);
      }
    }
    unitBox.dispose();

    batcher.buildInto(this.roadGroup);
  }

  private buildInteractiveMarkers(raceEvents: RaceEventDef[]): void {
    const markerBatcher = new StaticMeshBatcher();
    const archGeo = new THREE.BoxGeometry(9.6, 0.72, 1.4);
    const legGeo = new THREE.BoxGeometry(0.45, 5.8, 0.65);
    const gRingGeo = new THREE.RingGeometry(4.2, 5.1, 28);
    gRingGeo.rotateX(-Math.PI / 2);
    const gRingMat = new THREE.MeshBasicMaterial({
      color: 0x06b6d4,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.85,
      polygonOffset: true,
      polygonOffsetFactor: -2,
    });
    const evRingGeo = new THREE.RingGeometry(4.8, 5.9, 28);
    evRingGeo.rotateX(-Math.PI / 2);
    const evRingMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      side: THREE.DoubleSide,
      transparent: true,
      opacity: 0.82,
    });
    const pillarGeo = new THREE.CylinderGeometry(0.18, 0.45, 22, 8, 1, true);
    const pillarMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.2,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    for (const g of this.roads.garages) {
      const y = this.terrain.getHeightAt(g.x, g.z);
      const ring = new THREE.Mesh(gRingGeo, gRingMat);
      ring.position.set(g.x, y + 0.08, g.z);
      this.markerGroup.add(ring);
      this.markerRingMeshes.push(ring);

      // Grounded garage sign gantry batched into shared draw calls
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

      markerBatcher.add(pillarGeo, pillarMat, { x: start.x, y: y + 11, z: start.z });
    }

    archGeo.dispose();
    legGeo.dispose();
    pillarGeo.dispose();
    markerBatcher.buildInto(this.markerGroup);
  }

  public applyQuality(quality: QualityProfile, playerX: number, playerZ: number): void {
    this.viewDistanceChunks = QUALITY_PROFILES[quality].viewDistanceChunks;
    this.lastPlayerChunkX = Number.NaN;
    this.updateStreaming(playerX, playerZ, false);
  }

  /**
   * Time-sliced chunk streaming: builds at most 1 chunk per frame during driving so crossing boundaries NEVER lags!
   */
  public updateStreaming(playerX: number, playerZ: number, syncAll = false): void {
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
          if (Math.abs(cx) > 5 || Math.abs(cz) > 5) continue;
          const key = `${cx},${cz}`;
          needed.add(key);
          if (!this.chunks.has(key)) {
            queue.push({ cx, cz, distSq: dx * dx + dz * dz });
          }
        }
      }

      // Unload out-of-range chunks
      for (const [key, chunk] of this.chunks.entries()) {
        if (!needed.has(key)) {
          this.chunkGroup.remove(chunk.group);
          chunk.dispose(this.collisions);
          this.chunks.delete(key);
        }
      }

      queue.sort((a, b) => a.distSq - b.distSq);
      this.pendingCoords = queue;
    }

    // Build queued chunks smoothly (1 per frame during play, all on initial boot)
    const budget = syncAll ? this.pendingCoords.length : 1;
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
        this.collisions
      );
      this.chunks.set(key, chunk);
      this.chunkGroup.add(chunk.group);
      built++;
    }

    // Distance shadow culling: keep identical visible shadows within the ±68m sun frustum
    // while skipping shadow-pass draws for distant chunks.
    for (const chunk of this.chunks.values()) {
      const distX = Math.abs(chunk.cx * CHUNK_SIZE + CHUNK_SIZE * 0.5 - playerX);
      const distZ = Math.abs(chunk.cz * CHUNK_SIZE + CHUNK_SIZE * 0.5 - playerZ);
      chunk.setShadowCasting(distX < 125 && distZ < 125);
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

    // Dielectric asphalt NEVER turns metallic — prevents blinding sun/sky road glare!
    this.materials.asphalt.roughness = 0.92 - roadWetness * 0.34;
    this.materials.asphalt.metalness = roadWetness * 0.05;
    this.materials.bridge.roughness = 0.88 - roadWetness * 0.32;
    this.materials.bridge.metalness = 0.02 + roadWetness * 0.04;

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
  }

  public dispose(): void {
    for (const chunk of this.chunks.values()) {
      chunk.dispose(this.collisions);
    }
    this.chunks.clear();
    this.sharedGeos.dispose();
  }
}
