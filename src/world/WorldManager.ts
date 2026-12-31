import * as THREE from 'three';
import { CHUNK_SIZE, QUALITY_PROFILES } from '../game/GameConfig';
import { QualityProfile } from '../game/types';
import { CollisionSystem } from '../physics/CollisionSystem';
import { ProceduralTexturePack } from '../utils/ProceduralTextures';
import { RaceEventDef } from '../racing/RaceEvent';
import { RoadNetwork, RoadSegment } from './RoadNetwork';
import { TerrainSystem } from './Terrain';
import { createWorldMaterials, WorldChunk, WorldMaterials } from './WorldChunk';

export class WorldManager {
  public readonly roads: RoadNetwork;
  public readonly terrain: TerrainSystem;
  public readonly materials: WorldMaterials;
  public readonly roadGroup = new THREE.Group();
  public readonly markerGroup = new THREE.Group();
  public readonly chunkGroup = new THREE.Group();

  private readonly chunks = new Map<string, WorldChunk>();
  private readonly collisions: CollisionSystem;
  private viewDistanceChunks = 3;
  private lastPlayerChunkX = Number.NaN;
  private lastPlayerChunkZ = Number.NaN;
  private markerRingMeshes: THREE.Mesh[] = [];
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
    this.collisions = collisions;
    this.viewDistanceChunks = QUALITY_PROFILES[quality].viewDistanceChunks;

    this.buildRoadMeshes();
    this.buildInteractiveMarkers(raceEvents);

    scene.add(this.chunkGroup);
    scene.add(this.roadGroup);
    scene.add(this.markerGroup);

    // Pre-stream around spawn
    this.updateStreaming(0, 0);
  }

  private buildRoadMeshes(): void {
    const poleMatrices: THREE.Matrix4[] = [];
    const bulbMatrices: THREE.Matrix4[] = [];
    const dummy = new THREE.Object3D();

    for (const seg of this.roads.segments) {
      this.addRoadSegmentMesh(seg, poleMatrices, bulbMatrices, dummy);
    }

    // Add rounded intersection junction pads at every node to eliminate gaps
    for (const node of this.roads.nodes.values()) {
      const geo = new THREE.CylinderGeometry(11.5, 12.2, 0.36, 16);
      const isDirt = node.region === 'countryside' && node.id !== 'CS_S';
      const pad = new THREE.Mesh(geo, isDirt ? this.materials.dirtRoad : this.materials.asphalt);
      pad.position.set(node.x, node.y - 0.17, node.z);
      pad.receiveShadow = true;
      this.roadGroup.add(pad);
    }

    // Instanced streetlights along urban/highway roads
    if (poleMatrices.length > 0) {
      const poleGeo = new THREE.CylinderGeometry(0.14, 0.18, 7.6, 6);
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
  }

  private addRoadSegmentMesh(
    seg: RoadSegment,
    poleMatrices: THREE.Matrix4[],
    bulbMatrices: THREE.Matrix4[],
    dummy: THREE.Object3D
  ): void {
    const dx = seg.b.x - seg.a.x;
    const dy = seg.b.y - seg.a.y;
    const dz = seg.b.z - seg.a.z;
    const horizLen = Math.hypot(dx, dz);
    const fullLen = Math.hypot(horizLen, dy);
    const yaw = Math.atan2(dx, dz);
    const pitch = -Math.atan2(dy, horizLen);

    const geo = new THREE.BoxGeometry(seg.width, 0.36, fullLen + 4);
    // Repeat UV along length for crisp dashed lane lines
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

    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.set(
      (seg.a.x + seg.b.x) * 0.5,
      (seg.a.y + seg.b.y) * 0.5 - 0.16,
      (seg.a.z + seg.b.z) * 0.5
    );
    mesh.rotation.order = 'YXZ';
    mesh.rotation.y = yaw;
    mesh.rotation.x = pitch;
    mesh.receiveShadow = true;
    this.roadGroup.add(mesh);

    // Side guardrails / bridge parapets
    if (seg.surface === 'bridge' || seg.region === 'mountain') {
      const railGeo = new THREE.BoxGeometry(0.45, 0.9, fullLen);
      for (const side of [-1, 1]) {
        const rail = new THREE.Mesh(railGeo, this.materials.concrete);
        const nx = -dz / horizLen;
        const nz = dx / horizLen;
        rail.position.set(
          (seg.a.x + seg.b.x) * 0.5 + nx * side * (seg.width * 0.5 + 0.35),
          (seg.a.y + seg.b.y) * 0.5 + 0.4,
          (seg.a.z + seg.b.z) * 0.5 + nz * side * (seg.width * 0.5 + 0.35)
        );
        rail.rotation.order = 'YXZ';
        rail.rotation.y = yaw;
        rail.rotation.x = pitch;
        this.roadGroup.add(rail);
      }
    }

    // Bridge support piers into ocean
    if (seg.surface === 'bridge') {
      const pierCount = Math.max(2, Math.floor(horizLen / 46));
      for (let i = 1; i < pierCount; i++) {
        const t = i / pierCount;
        const px = seg.a.x + dx * t;
        const py = seg.a.y + dy * t;
        const pz = seg.a.z + dz * t;
        const pier = new THREE.Mesh(
          new THREE.CylinderGeometry(1.4, 1.8, 12, 8),
          this.materials.concrete
        );
        pier.position.set(px, py - 6.0, pz);
        this.roadGroup.add(pier);
      }
    }

    // Streetlight placement along lit segments
    if (seg.hasLights) {
      const spacing = 42;
      const count = Math.floor(horizLen / spacing);
      const nx = -dz / horizLen;
      const nz = dx / horizLen;
      for (let i = 1; i < count; i++) {
        const t = i / count;
        const side = i % 2 === 0 ? 1 : -1;
        const lx = seg.a.x + dx * t + nx * side * (seg.width * 0.5 + 1.4);
        const ly = seg.a.y + dy * t;
        const lz = seg.a.z + dz * t + nz * side * (seg.width * 0.5 + 1.4);

        dummy.position.set(lx, ly + 3.8, lz);
        dummy.rotation.set(0, yaw, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        poleMatrices.push(dummy.matrix.clone());

        dummy.position.set(lx - nx * side * 0.7, ly + 7.55, lz - nz * side * 0.7);
        dummy.rotation.set(0, yaw, 0);
        dummy.updateMatrix();
        bulbMatrices.push(dummy.matrix.clone());
      }
    }
  }

  private buildInteractiveMarkers(raceEvents: RaceEventDef[]): void {
    // Garage bay rings & pillars
    for (const g of this.roads.garages) {
      const y = this.terrain.getHeightAt(g.x, g.z);
      const ringGeo = new THREE.RingGeometry(4.2, 5.1, 32);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0x06b6d4,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(g.x, y + 0.14, g.z);
      this.markerGroup.add(ring);
      this.markerRingMeshes.push(ring);

      const arch = new THREE.Mesh(
        new THREE.BoxGeometry(9.2, 0.7, 1.4),
        this.materials.neonCyan
      );
      arch.position.set(g.x, y + 5.2, g.z);
      this.markerGroup.add(arch);
    }

    // Race event start beacons
    for (const ev of raceEvents) {
      const start = ev.waypoints[0];
      const y = this.terrain.getHeightAt(start.x, start.z);
      const ringGeo = new THREE.RingGeometry(4.8, 5.9, 32);
      ringGeo.rotateX(-Math.PI / 2);
      const ringMat = new THREE.MeshBasicMaterial({
        color: 0xf59e0b,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.82,
      });
      const ring = new THREE.Mesh(ringGeo, ringMat);
      ring.position.set(start.x, y + 0.16, start.z);
      this.markerGroup.add(ring);
      this.markerRingMeshes.push(ring);

      const pillar = new THREE.Mesh(
        new THREE.CylinderGeometry(0.18, 0.45, 22, 10, 1, true),
        new THREE.MeshBasicMaterial({
          color: 0xf59e0b,
          transparent: true,
          opacity: 0.22,
          side: THREE.DoubleSide,
          depthWrite: false,
        })
      );
      pillar.position.set(start.x, y + 11, start.z);
      this.markerGroup.add(pillar);
    }
  }

  public applyQuality(quality: QualityProfile, playerX: number, playerZ: number): void {
    this.viewDistanceChunks = QUALITY_PROFILES[quality].viewDistanceChunks;
    this.lastPlayerChunkX = Number.NaN;
    this.updateStreaming(playerX, playerZ);
  }

  public updateStreaming(playerX: number, playerZ: number): void {
    const pcx = Math.floor(playerX / CHUNK_SIZE);
    const pcz = Math.floor(playerZ / CHUNK_SIZE);
    if (pcx === this.lastPlayerChunkX && pcz === this.lastPlayerChunkZ) return;
    this.lastPlayerChunkX = pcx;
    this.lastPlayerChunkZ = pcz;

    const needed = new Set<string>();
    const r = this.viewDistanceChunks;
    for (let dx = -r; dx <= r; dx++) {
      for (let dz = -r; dz <= r; dz++) {
        const cx = pcx + dx;
        const cz = pcz + dz;
        if (Math.abs(cx) > 5 || Math.abs(cz) > 5) continue;
        const key = `${cx},${cz}`;
        needed.add(key);
        if (!this.chunks.has(key)) {
          const chunk = new WorldChunk(
            cx,
            cz,
            this.roads,
            this.terrain,
            this.materials,
            this.collisions
          );
          this.chunks.set(key, chunk);
          this.chunkGroup.add(chunk.group);
        }
      }
    }

    // Unload distant chunks
    for (const [key, chunk] of this.chunks.entries()) {
      if (!needed.has(key)) {
        this.chunkGroup.remove(chunk.group);
        chunk.dispose(this.collisions);
        this.chunks.delete(key);
      }
    }
  }

  public updateVisuals(dt: number, nightFactor: number, roadWetness: number): void {
    this.elapsed += dt;

    // Night window glow & streetlight bulbs
    this.materials.glassTower.emissiveIntensity = 0.08 + nightFactor * 1.15;
    this.materials.concreteBuilding.emissiveIntensity = 0.06 + nightFactor * 0.95;
    this.materials.lampBulb.emissiveIntensity = 0.15 + nightFactor * 3.2;

    // Wet road sheen & roughness response
    this.materials.asphalt.roughness = 0.82 - roadWetness * 0.56;
    this.materials.asphalt.metalness = 0.06 + roadWetness * 0.42;
    this.materials.bridge.roughness = 0.74 - roadWetness * 0.52;
    this.materials.bridge.metalness = 0.12 + roadWetness * 0.38;

    // Subtle beacon scale breathing (3D world markers only)
    const s = 1 + Math.sin(this.elapsed * 2.5) * 0.08;
    for (const m of this.markerRingMeshes) {
      m.scale.set(s, s, 1);
    }
  }

  public dispose(): void {
    for (const chunk of this.chunks.values()) {
      chunk.dispose(this.collisions);
    }
    this.chunks.clear();
  }
}
