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
    dt = Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0;
    if (!Number.isFinite(this.t)) this.t = 0.5;
    if (!Number.isFinite(this.cruiseSpeed) || this.cruiseSpeed < 0) this.cruiseSpeed = 13.5;

    // Check obstacle braking in front (player or other traffic).
    // Forward is the segment travel direction, not body.yaw (which a
    // collision may have knocked sideways and which is stale across a
    // segment transition).
    let speedFactor = 1.0;
    const fwdX = this.forward ? this.segment.dirX : -this.segment.dirX;
    const fwdZ = this.forward ? this.segment.dirZ : -this.segment.dirZ;
    // Right-hand lane normal, matching computeWorldPose.
    const rightX = -fwdZ;
    const rightZ = fwdX;

    const checkObstacle = (
      ox: number,
      oz: number,
      obstacleYaw: number | null,
      minDist: number
    ) => {
      const rx = ox - this.body.x;
      const rz = oz - this.body.z;
      // Longitudinal projection: only obstacles actually AHEAD count.
      // proj > -2.5 used to brake (to a full stop) for vehicles behind
      // or alongside, and (proj - 8) / minDist never reached 1 at
      // minDist, so braking also snapped on discontinuously.
      const proj = rx * fwdX + rz * fwdZ;
      if (proj <= 0 || proj >= minDist) return;
      const lat = Math.abs(rx * rightX + rz * rightZ);
      if (lat >= 3.6) return;
      // Oncoming traffic in its own lane is passing, not an obstacle;
      // only a near head-on overlap (same lane) should brake us.
      if (obstacleYaw !== null && lat > 2.2) {
        const headingDot = Math.sin(obstacleYaw) * fwdX + Math.cos(obstacleYaw) * fwdZ;
        if (headingDot < 0) return;
      }
      const stopDist = 8.0;
      const factor = Math.max(0, Math.min(1, (proj - stopDist) / Math.max(1, minDist - stopDist)));
      speedFactor = Math.min(speedFactor, factor);
    };

    checkObstacle(playerBody.x, playerBody.z, null, 24);
    for (let i = 0; i < others.length; i++) {
      const o = others[i];
      if (o === this) continue;
      checkObstacle(o.body.x, o.body.z, o.body.yaw, 16);
    }

    this.stopped = speedFactor < 0.25;
    const speed = this.cruiseSpeed * speedFactor;
    const dir = this.forward ? 1 : -1;
    this.t += (dir * speed * dt) / Math.max(10, this.segment.length);

    let waitingAtNode = false;
    // Intersection transition (wait cleanly if player is parked right at the intersection)
    if (this.t >= 1 || this.t <= 0) {
      const arrivedNode = this.t >= 1 ? this.segment.b : this.segment.a;
      const distPlayerNode = Math.hypot(arrivedNode.x - playerBody.x, arrivedNode.z - playerBody.z);
      if (distPlayerNode < 9.5) {
        this.t = Math.max(0.02, Math.min(0.98, this.t));
        this.stopped = true;
        waitingAtNode = true;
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
    // Velocity along the NEW heading (segment may just have changed),
    // and zero while held at a node instead of reporting cruise speed.
    const effectiveSpeed = waitingAtNode ? 0 : speed;
    this.body.vx = Math.sin(pose.yaw) * effectiveSpeed;
    this.body.vz = Math.cos(pose.yaw) * effectiveSpeed;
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
