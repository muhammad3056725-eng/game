import { HandlingMode } from '../game/types';
import { VehicleControlInput } from '../vehicles/VehicleController';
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
    manualTransmission: boolean
  ): { hitStatic: boolean; impactIntensity: number } {
    const roadQ = this.roads.queryClosestRoad(body.x, body.z);
    const offRoad = roadQ.edgeDist > 2.6;
    const groundY = this.terrain.getHeightAt(body.x, body.z);
    const normal = this.terrain.getNormalAt(body.x, body.z);

    body.step(
      dt,
      input,
      handlingMode,
      weatherGripMul,
      roadQ.surface,
      offRoad,
      manualTransmission,
      groundY,
      normal.nx,
      normal.nz
    );

    // Keep car above sea floor slightly if driving off coastal cliff
    if (body.y < -1.5) {
      body.y = -1.5;
    }

    const hit = this.collisions.resolveCircleVsStatic(
      body.x,
      body.z,
      body.getBoundingRadius(),
      body.yaw
    );
    if (hit) {
      body.applyStaticCollision(hit.normalX, hit.normalZ, hit.penetration, hit.localHitX, hit.localHitZ);
      return { hitStatic: true, impactIntensity: body.lastImpactIntensity };
    }
    return { hitStatic: false, impactIntensity: 0 };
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
