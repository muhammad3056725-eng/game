import { HandlingMode } from '../game/types';
import { clamp } from '../utils/MathUtils';
import { VehicleControlInput } from '../vehicles/VehicleController';
import { DOWNTOWN_BOOST_PADS, queryRampAt } from '../world/DowntownDetail';
import { RoadNetwork } from '../world/RoadNetwork';
import { TerrainSystem } from '../world/Terrain';
import { CollisionSystem } from './CollisionSystem';
import { VehiclePhysicsBody } from './VehiclePhysics';

/**
 * Capsule footprint of a vehicle: segment along its forward axis plus a
 * radius of half the body width. A single centre circle (old model) let the
 * nose/tail sink ~1 m into walls and other cars while the sides had an
 * invisible margin; the capsule matches the actual rectangle closely.
 */
function capsuleOf(body: VehiclePhysicsBody): {
  ax: number; az: number; bx: number; bz: number; radius: number; halfLen: number;
} {
  const radius = Math.max(0.35, (Number.isFinite(body.spec.width) ? body.spec.width : 1.8) * 0.5);
  const halfLen = Math.max(radius, (Number.isFinite(body.spec.length) ? body.spec.length : 4.6) * 0.5);
  const off = halfLen - radius;
  const fx = Math.sin(body.yaw);
  const fz = Math.cos(body.yaw);
  return {
    ax: body.x - fx * off,
    az: body.z - fz * off,
    bx: body.x + fx * off,
    bz: body.z + fz * off,
    radius,
    halfLen,
  };
}

/** Closest points between two 2D segments; returns delta from A to B. */
function segmentDelta(
  a: { ax: number; az: number; bx: number; bz: number },
  b: { ax: number; az: number; bx: number; bz: number }
): { dx: number; dz: number } {
  const d1x = a.bx - a.ax;
  const d1z = a.bz - a.az;
  const d2x = b.bx - b.ax;
  const d2z = b.bz - b.az;
  const rx = a.ax - b.ax;
  const rz = a.az - b.az;
  const aSq = d1x * d1x + d1z * d1z;
  const eSq = d2x * d2x + d2z * d2z;
  const f = d2x * rx + d2z * rz;
  let s: number;
  let t: number;
  if (aSq <= 1e-9 && eSq <= 1e-9) {
    s = 0; t = 0;
  } else if (aSq <= 1e-9) {
    s = 0; t = clamp(f / eSq, 0, 1);
  } else {
    const c = d1x * rx + d1z * rz;
    if (eSq <= 1e-9) {
      t = 0; s = clamp(-c / aSq, 0, 1);
    } else {
      const bDot = d1x * d2x + d1z * d2z;
      const denom = aSq * eSq - bDot * bDot;
      s = denom > 1e-9 ? clamp((bDot * f - c * eSq) / denom, 0, 1) : 0;
      t = (bDot * s + f) / eSq;
      if (t < 0) { t = 0; s = clamp(-c / aSq, 0, 1); }
      else if (t > 1) { t = 1; s = clamp((bDot - c) / aSq, 0, 1); }
    }
  }
  const pax = a.ax + d1x * s;
  const paz = a.az + d1z * s;
  const pbx = b.ax + d2x * t;
  const pbz = b.az + d2z * t;
  return { dx: pbx - pax, dz: pbz - paz };
}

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
    if (!Number.isFinite(dt) || dt <= 0) {
      return { hitStatic: false, impactIntensity: 0, hitBoostPad: false };
    }
    // Substep so neither a frame hitch nor top speed can tunnel through a
    // thin wall: each substep integrates at most 1/60 s and moves < ~0.85 m.
    const speed = Math.hypot(body.vx, body.vz);
    const steps = clamp(
      Math.ceil(Math.max(dt / (1 / 60), (speed * dt) / 0.85)),
      1,
      6
    );
    const subDt = dt / steps;
    let hitStatic = false;
    let impactIntensity = 0;
    let hitBoostPad = false;
    let justShifted = false;
    let justLanded = false;
    for (let i = 0; i < steps; i++) {
      const res = this.stepVehicleOnce(
        body, subDt, input, handlingMode, weatherGripMul, manualTransmission, holdStill
      );
      hitStatic = hitStatic || res.hitStatic;
      impactIntensity = Math.max(impactIntensity, res.impactIntensity);
      hitBoostPad = hitBoostPad || res.hitBoostPad;
      // body.step() resets these flags each substep; preserve across them.
      justShifted = justShifted || body.justShifted;
      justLanded = justLanded || body.justLanded;
    }
    body.justShifted = justShifted;
    body.justLanded = justLanded;
    if (impactIntensity > 0) {
      body.lastImpactIntensity = Math.max(body.lastImpactIntensity, impactIntensity);
    }
    return { hitStatic, impactIntensity, hitBoostPad };
  }

  private stepVehicleOnce(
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

    // Downtown Nitro Boost Pads. Require actual forward motion: a car parked
    // or reversing on a pad must not be launched every cooldown cycle.
    let hitBoostPad = false;
    if (!holdStill && body.boostPadCooldown <= 0 && !body.airborne && body.forwardSpeed > 3) {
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

    // Multi-circle capsule vs static boxes. Resolve the deepest contact,
    // then re-check: a corner formed by two boxes needs a second pass
    // instead of being pushed into the neighbouring box until next frame.
    const cap = capsuleOf(body);
    const span = cap.halfLen - cap.radius;
    const circleCount = span <= 0.01 ? 1 : Math.min(7, Math.ceil((span * 2) / (cap.radius * 1.1)) + 1);
    let hitStatic = false;
    let impactIntensity = 0;
    for (let iter = 0; iter < 3; iter++) {
      const fx = Math.sin(body.yaw);
      const fz = Math.cos(body.yaw);
      let best: ReturnType<CollisionSystem['resolveCircleVsStatic']> = null;
      let bestOff = 0;
      for (let c = 0; c < circleCount; c++) {
        const off = circleCount === 1 ? 0 : -span + (2 * span * c) / (circleCount - 1);
        const hit = this.collisions.resolveCircleVsStatic(
          body.x + fx * off,
          body.z + fz * off,
          cap.radius,
          body.yaw
        );
        if (hit && (!best || hit.penetration > best.penetration)) {
          best = hit;
          bestOff = off;
        }
      }
      if (!best) break;
      hitStatic = true;
      // Report the hit location along the body (front circle => front damage)
      const localHitZ = clamp(best.localHitZ * 0.5 + bestOff / cap.halfLen, -1, 1);
      body.applyStaticCollision(best.normalX, best.normalZ, best.penetration, best.localHitX, localHitZ);
      impactIntensity = Math.max(impactIntensity, body.lastImpactIntensity);
    }
    return { hitStatic, impactIntensity, hitBoostPad };
  }

  /**
   * Elastic impulse collision between two dynamic vehicles (capsule vs capsule).
   */
  public resolveVehiclePair(a: VehiclePhysicsBody, b: VehiclePhysicsBody): number {
    if (![a.x, a.z, b.x, b.z, a.vx, a.vz, b.vx, b.vz].every(Number.isFinite)) return 0;
    const capA = capsuleOf(a);
    const capB = capsuleOf(b);
    const minDist = capA.radius + capB.radius;
    const { dx, dz } = segmentDelta(capA, capB);
    const distSq = dx * dx + dz * dz;
    if (distSq >= minDist * minDist) return 0;

    let nx: number;
    let nz: number;
    let dist: number;
    if (distSq > 0.0001) {
      dist = Math.sqrt(distSq);
      nx = dx / dist;
      nz = dz / dist;
    } else {
      // Centres/segments coincide (spawn overlap): separate along A's
      // forward axis instead of returning 0 and staying stuck forever.
      dist = 0;
      nx = Math.sin(a.yaw);
      nz = Math.cos(a.yaw);
      if (Math.hypot(nx, nz) < 0.0001) { nx = 1; nz = 0; }
    }
    const overlap = minDist - dist;

    const massA = Math.max(1, a.spec.mass);
    const massB = Math.max(1, b.spec.mass);
    const totalMass = massA + massB;
    const ratioA = massB / totalMass;
    const ratioB = massA / totalMass;

    a.x -= nx * overlap * ratioA;
    a.z -= nz * overlap * ratioA;
    b.x += nx * overlap * ratioB;
    b.z += nz * overlap * ratioB;

    const rvx = b.vx - a.vx;
    const rvz = b.vz - a.vz;
    const velAlongNormal = rvx * nx + rvz * nz;
    if (velAlongNormal > 0) return 0;

    const e = 0.35;
    const j = (-(1 + e) * velAlongNormal) / (1 / massA + 1 / massB);
    const ix = j * nx;
    const iz = j * nz;

    a.vx -= ix / massA;
    a.vz -= iz / massA;
    b.vx += ix / massB;
    b.vz += iz / massB;

    const impact = Math.abs(velAlongNormal);
    a.lastImpactIntensity = Math.max(a.lastImpactIntensity, impact);
    b.lastImpactIntensity = Math.max(b.lastImpactIntensity, impact);
    return impact;
  }
}
