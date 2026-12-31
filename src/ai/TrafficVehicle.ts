import { RoadNetwork, RoadSegment } from '../world/RoadNetwork';
import { TerrainSystem } from '../world/Terrain';
import { VehicleMesh } from '../vehicles/Vehicle';
import { VehiclePhysicsBody } from '../physics/VehiclePhysics';
import { computeEffectiveSpec, createDefaultCustomization } from '../vehicles/VehicleConfig';
import { VEHICLE_REGISTRY } from '../vehicles/VehicleRegistry';
import * as THREE from 'three';

export class TrafficVehicle {
  public readonly mesh: VehicleMesh;
  public readonly body: VehiclePhysicsBody;
  public segment: RoadSegment;
  public forward = true;
  public t = 0;
  public laneOffset = 3.6;
  public cruiseSpeed = 13.5; // m/s (~48 km/h)
  public stopped = false;

  constructor(
    scene: THREE.Scene,
    segment: RoadSegment,
    t: number,
    forward: boolean,
    colorHex: string,
    contactShadowTex: THREE.CanvasTexture,
    terrain: TerrainSystem
  ) {
    const trafficIds = [
      'stallion-gt69',
      'cheetah-nomad',
      'blitzkrieg-m4',
      'kuroki-r34',
      'rallye-quattro',
      'nomad-trailblazer',
      'summit-luxury-4x4',
      'titan-dually',
      'medevac-ambulance',
      'metro-transit-bus',
    ];
    const pickedId = trafficIds[Math.floor(Math.random() * trafficIds.length)];
    const baseSpec = VEHICLE_REGISTRY.find((v) => v.id === pickedId) || VEHICLE_REGISTRY[0];
    const finalColor =
      pickedId === 'medevac-ambulance' || pickedId === 'metro-transit-bus'
        ? baseSpec.defaultColor
        : colorHex;
    const custom = createDefaultCustomization(finalColor);
    custom.paintFinish = 'gloss';
    custom.spoilerStyle = 0;
    custom.bodyKit = 0;
    const eff = computeEffectiveSpec(baseSpec, custom.upgrades);

    this.segment = segment;
    this.t = t;
    this.forward = forward;
    this.laneOffset = Math.min(4.2, segment.width * 0.24);
    this.cruiseSpeed = Math.min(20, (segment.speedLimitKmh / 3.6) * (0.62 + Math.random() * 0.2));

    this.mesh = new VehicleMesh(baseSpec, custom, contactShadowTex, {
      isPlayer: false,
      castShadow: false,
    });
    const p = this.computeWorldPose(terrain);
    this.body = new VehiclePhysicsBody(eff, p.x, p.y, p.z, p.yaw);
    this.mesh.root.position.set(p.x, p.y, p.z);
    this.mesh.root.rotation.y = p.yaw;
    scene.add(this.mesh.root);
  }

  public computeWorldPose(terrain: TerrainSystem): { x: number; y: number; z: number; yaw: number } {
    const s = this.segment;
    const dx = s.b.x - s.a.x;
    const dz = s.b.z - s.a.z;
    const dirX = this.forward ? s.dirX : -s.dirX;
    const dirZ = this.forward ? s.dirZ : -s.dirZ;
    // Right-hand lane normal
    const rightX = -dirZ;
    const rightZ = dirX;
    const x = s.a.x + dx * this.t + rightX * this.laneOffset;
    const z = s.a.z + dz * this.t + rightZ * this.laneOffset;
    const y = terrain.getHeightAt(x, z);
    const yaw = Math.atan2(dirX, dirZ);
    return { x, y, z, yaw };
  }

  public update(
    dt: number,
    roads: RoadNetwork,
    terrain: TerrainSystem,
    playerBody: VehiclePhysicsBody,
    others: TrafficVehicle[],
    nightFactor: number
  ): void {
    // Check obstacle braking in front (player or other traffic)
    let speedFactor = 1.0;
    const fwdX = Math.sin(this.body.yaw);
    const fwdZ = Math.cos(this.body.yaw);

    const checkObstacle = (ox: number, oz: number, minDist: number) => {
      const rx = ox - this.body.x;
      const rz = oz - this.body.z;
      const proj = rx * fwdX + rz * fwdZ;
      if (proj > -2.5 && proj < minDist) {
        const lat = Math.abs(rx * fwdZ - rz * fwdX);
        if (lat < 4.2) {
          speedFactor = Math.min(speedFactor, Math.max(0, (proj - 8.0) / minDist));
        }
      }
    };

    checkObstacle(playerBody.x, playerBody.z, 24);
    for (let i = 0; i < others.length; i++) {
      const o = others[i];
      if (o === this) continue;
      checkObstacle(o.body.x, o.body.z, 16);
    }

    this.stopped = speedFactor < 0.25;
    const speed = this.cruiseSpeed * speedFactor;
    const dir = this.forward ? 1 : -1;
    this.t += (dir * speed * dt) / Math.max(10, this.segment.length);

    // Intersection transition (wait cleanly if player is parked right at the intersection)
    if (this.t >= 1 || this.t <= 0) {
      const arrivedNode = this.t >= 1 ? this.segment.b : this.segment.a;
      const distPlayerNode = Math.hypot(arrivedNode.x - playerBody.x, arrivedNode.z - playerBody.z);
      if (distPlayerNode < 9.5) {
        this.t = Math.max(0.02, Math.min(0.98, this.t));
        this.stopped = true;
      } else {
        const choices = roads.adjacency.get(arrivedNode.id) || [];
        const nonBack = choices.filter((c) => c !== this.segment);
        const nextSeg =
          nonBack.length > 0
            ? nonBack[Math.floor(Math.random() * nonBack.length)]
            : this.segment;
        this.segment = nextSeg;
        this.forward = nextSeg.a.id === arrivedNode.id;
        this.t = this.forward ? 0.02 : 0.98;
        this.laneOffset = Math.min(4.2, nextSeg.width * 0.24);
        this.cruiseSpeed = Math.min(21, (nextSeg.speedLimitKmh / 3.6) * (0.62 + Math.random() * 0.2));
      }
    }

    const pose = this.computeWorldPose(terrain);
    this.body.x = pose.x;
    this.body.y = pose.y;
    this.body.z = pose.z;
    this.body.yaw = pose.yaw;
    this.body.vx = fwdX * speed;
    this.body.vz = fwdZ * speed;
    this.body.wheelSpinRad += (speed / this.body.spec.wheelRadius) * dt;

    this.mesh.root.position.set(pose.x, pose.y, pose.z);
    this.mesh.root.rotation.y = pose.yaw;
    this.mesh.updateVisuals(dt, 0, this.body.wheelSpinRad, this.stopped, nightFactor, 0, 0, [0, 0, 0, 0]);
  }

  public dispose(scene: THREE.Scene): void {
    scene.remove(this.mesh.root);
    this.mesh.dispose();
  }
}
