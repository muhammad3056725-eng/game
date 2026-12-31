import * as THREE from 'three';
import { QUALITY_PROFILES } from '../game/GameConfig';
import { QualityProfile } from '../game/types';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { VehiclePhysicsBody } from '../physics/VehiclePhysics';
import { RoadNetwork } from '../world/RoadNetwork';
import { TerrainSystem } from '../world/Terrain';
import { TrafficVehicle } from './TrafficVehicle';

const TRAFFIC_COLORS = [
  '#cfd5dc',
  '#475569',
  '#1e293b',
  '#64748b',
  '#8c2d2d',
  '#2c4d6e',
  '#7c7669',
  '#375a45',
];

export class TrafficManager {
  public readonly vehicles: TrafficVehicle[] = [];
  private readonly scene: THREE.Scene;
  private readonly roads: RoadNetwork;
  private readonly terrain: TerrainSystem;
  private readonly contactShadowTex: THREE.CanvasTexture;
  private desiredCount = 11;

  constructor(
    scene: THREE.Scene,
    roads: RoadNetwork,
    terrain: TerrainSystem,
    contactShadowTex: THREE.CanvasTexture,
    quality: QualityProfile
  ) {
    this.scene = scene;
    this.roads = roads;
    this.terrain = terrain;
    this.contactShadowTex = contactShadowTex;
    this.desiredCount = QUALITY_PROFILES[quality].trafficCount;
    this.syncCount();
  }

  public applyQuality(quality: QualityProfile): void {
    this.desiredCount = QUALITY_PROFILES[quality].trafficCount;
    this.syncCount();
  }

  private syncCount(): void {
    while (this.vehicles.length < this.desiredCount) {
      const seg = this.roads.segments[Math.floor(Math.random() * this.roads.segments.length)];
      const t = 0.15 + Math.random() * 0.7;
      const forward = Math.random() > 0.5;
      const color = TRAFFIC_COLORS[this.vehicles.length % TRAFFIC_COLORS.length];
      this.vehicles.push(
        new TrafficVehicle(this.scene, seg, t, forward, color, this.contactShadowTex, this.terrain)
      );
    }
    while (this.vehicles.length > this.desiredCount) {
      const v = this.vehicles.pop();
      v?.dispose(this.scene);
    }
  }

  public update(
    dt: number,
    playerBody: VehiclePhysicsBody,
    physics: PhysicsWorld,
    nightFactor: number,
    visible: boolean
  ): { maxImpact: number; hitVehicle: TrafficVehicle | null } {
    let maxImpact = 0;
    let hitVehicle: TrafficVehicle | null = null;
    for (let i = 0; i < this.vehicles.length; i++) {
      const tv = this.vehicles[i];
      if (!visible) {
        tv.mesh.root.visible = false;
        continue;
      }
      tv.update(dt, this.roads, this.terrain, playerBody, this.vehicles, nightFactor);
      const dx = tv.body.x - playerBody.x;
      const dz = tv.body.z - playerBody.z;
      tv.mesh.root.visible = dx * dx + dz * dz < 250 * 250;
      const impact = physics.resolveVehiclePair(playerBody, tv.body);
      if (impact > maxImpact) {
        maxImpact = impact;
        hitVehicle = tv;
      }
    }
    if (visible && this.vehicles.length > 1) {
      for (let i = 0; i < this.vehicles.length; i++) {
        for (let j = i + 1; j < this.vehicles.length; j++) {
          physics.resolveVehiclePair(this.vehicles[i].body, this.vehicles[j].body);
        }
      }
    }
    return { maxImpact, hitVehicle };
  }

  public dispose(): void {
    for (const v of this.vehicles) {
      v.dispose(this.scene);
    }
    this.vehicles.length = 0;
  }
}
