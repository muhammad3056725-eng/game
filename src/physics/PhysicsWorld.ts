import { HandlingMode } from '../game/types';
import { clamp } from '../utils/MathUtils';
import { VehicleControlInput } from '../vehicles/VehicleController';
import { DOWNTOWN_BOOST_PADS, queryRampAt } from '../world/DowntownDetail';
import { RoadNetwork } from '../world/RoadNetwork';
import { TerrainSystem } from '../world/Terrain';
import { CollisionSystem } from './CollisionSystem';
import { VehiclePhysicsBody } from './VehiclePhysics';

export class PhysicsWorld {
  public readonly collisions: CollisionSystem;
  public readonly roads: RoadNetwork;
  public readonly terrain: TerrainSystem;

  constructor(collisions: CollisionSystem, roads: RoadNetwork, terrain: TerrainSystem) {
    this.collisions = collisions;
    this.roads = roads;
    this.terrain = terrain;
  }

  public stepVehicle(
    body: VehiclePhysicsBody,
    dt: number,
    input: VehicleControlInput,
    handlingMode: HandlingMode,
    weatherGripMul: number,
    manualTransmission: boolean,
    holdStill = false
  ): { hitStatic: boolean; impactIntensity: number; hitBoostPad: boolean } {
    const roadQ = this.roads.queryClosestRoad(body.x, body.z);
    const offRoad = roadQ.edgeDist > 2.6;
    let groundY = this.terrain.getHeightAt(body.x, body.z);
    if (roadQ.edgeDist <= 0.15 && roadQ.y > groundY) {
      groundY = roadQ.y;
    }
    const normal = this.terrain.getNormalAt(body.x, body.z);
    let effNormX = normal.nx;
    let effNormZ = normal.nz;

    // Downtown driveable jump ramps
    const ramp = queryRampAt(body.x, body.z);
    if (ramp && ramp.height >= groundY - 0.15) {
      groundY = Math.max(groundY, ramp.height);
      effNormX = ramp.normalX;
      effNormZ = ramp.normalZ;
      if (!holdStill && ramp.launchFactor > 0 && body.speedKmh > 52 && body.vy < 2.2) {
        body.vy = Math.max(body.vy, clamp(body.forwardSpeed * 0.34, 4.8, 12.2));
        body.airborne = true;
      }
    }

    // Downtown Nitro Boost Pads
    let hitBoostPad = false;
    if (!holdStill && body.boostPadCooldown <= 0 && !body.airborne) {
      for (let i = 0; i < DOWNTOWN_BOOST_PADS.length; i++) {
        const pad = DOWNTOWN_BOOST_PADS[i];
        const dx = body.x - pad.x;
        const dz = body.z - pad.z;
        if (dx * dx + dz * dz <= pad.radius * pad.radius) {
          body.boostPadCooldown = 1.6;
          body.nitro = 1.0;
          body.vx += Math.sin(body.yaw) * 9.5;
          body.vz += Math.cos(body.yaw) * 9.5;
          hitBoostPad = true;
          break;
        }
      }
    }

    // 4-corner wheel raycast terrain heights (FL, FR, RL, RR) for realistic suspension travel!
    const sinY = Math.sin(body.yaw);
    const cosY = Math.cos(body.yaw);
    const hTW = body.spec.trackWidth * 0.5;
    const hWB = body.spec.wheelbase * 0.5;
    const fl = this.terrain.getHeightAt(body.x + cosY * hTW + sinY * hWB, body.z - sinY * hTW + cosY * hWB);
    const fr = this.terrain.getHeightAt(body.x - cosY * hTW + sinY * hWB, body.z + sinY * hTW + cosY * hWB);
    const rl = this.terrain.getHeightAt(body.x + cosY * hTW - sinY * hWB, body.z - sinY * hTW - cosY * hWB);
    const rr = this.terrain.getHeightAt(body.x - cosY * hTW - sinY * hWB, body.z + sinY * hTW - cosY * hWB);

    body.step(
      dt,
      input,
      handlingMode,
      weatherGripMul,
      roadQ.surface,
      offRoad,
      manualTransmission,
      groundY,
      effNormX,
      effNormZ,
      [fl, fr, rl, rr],
      holdStill
    );

    // Keep car above sea floor if driving off coastal cliff
    const minSeaY = Math.max(groundY, -1.5);
    if (body.y < minSeaY) {
      body.y = minSeaY;
      if (body.vy < 0) body.vy = 0;
    }

    const hit = this.collisions.resolveCircleVsStatic(
      body.x,
      body.z,
      body.getBoundingRadius(),
      body.yaw
    );
    if (hit) {
      body.applyStaticCollision(hit.normalX, hit.normalZ, hit.penetration, hit.localHitX, hit.localHitZ);
      return { hitStatic: true, impactIntensity: body.lastImpactIntensity, hitBoostPad };
    }
    return { hitStatic: false, impactIntensity: 0, hitBoostPad };
  }

  /**
   * Elastic impulse collision between two dynamic vehicles.
   */
  public resolveVehiclePair(a: VehiclePhysicsBody, b: VehiclePhysicsBody): number {
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const minDist = a.getBoundingRadius() + b.getBoundingRadius();
    const distSq = dx * dx + dz * dz;
    if (distSq >= minDist * minDist || distSq < 0.0001) return 0;

    const dist = Math.sqrt(distSq);
    const nx = dx / dist;
    const nz = dz / dist;
    const overlap = minDist - dist;

    const totalMass = a.spec.mass + b.spec.mass;
    const ratioA = b.spec.mass / totalMass;
    const ratioB = a.spec.mass / totalMass;

    a.x -= nx * overlap * ratioA;
    a.z -= nz * overlap * ratioA;
    b.x += nx * overlap * ratioB;
    b.z += nz * overlap * ratioB;

    const rvx = b.vx - a.vx;
    const rvz = b.vz - a.vz;
    const velAlongNormal = rvx * nx + rvz * nz;
    if (velAlongNormal > 0) return 0;

    const e = 0.35;
    const j = (-(1 + e) * velAlongNormal) / (1 / a.spec.mass + 1 / b.spec.mass);
    const ix = j * nx;
    const iz = j * nz;

    a.vx -= ix / a.spec.mass;
    a.vz -= iz / a.spec.mass;
    b.vx += ix / b.spec.mass;
    b.vz += iz / b.spec.mass;

    const impact = Math.abs(velAlongNormal);
    a.lastImpactIntensity = Math.max(a.lastImpactIntensity, impact);
    b.lastImpactIntensity = Math.max(b.lastImpactIntensity, impact);
    return impact;
  }
}
