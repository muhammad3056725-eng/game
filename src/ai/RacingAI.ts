import { AIPersonality } from '../game/types';
import { clamp, normalizeAngle } from '../utils/MathUtils';
import { VehiclePhysicsBody } from '../physics/VehiclePhysics';
import { VehicleControlInput, emptyVehicleInput } from '../vehicles/VehicleController';
import { Waypoint } from '../racing/RaceEvent';

const PERSONALITY_TUNE: Record<
  AIPersonality,
  { speedFactor: number; brakeEarly: number; aggroOffset: number }
> = {
  aggressive: { speedFactor: 1.03, brakeEarly: 0.78, aggroOffset: 2.2 },
  defensive: { speedFactor: 0.94, brakeEarly: 1.15, aggroOffset: -1.8 },
  technical: { speedFactor: 0.99, brakeEarly: 1.05, aggroOffset: 0.0 },
  balanced: { speedFactor: 0.97, brakeEarly: 0.95, aggroOffset: 0.8 },
};

export class RacingAI {
  public readonly personality: AIPersonality;
  public readonly name: string;
  public waypointIndex = 1;
  public lap = 1;
  public finished = false;
  public finishTimeMs = 0;
  private stuckTimer = 0;
  private reverseTimer = 0;

  constructor(name: string, personality: AIPersonality) {
    this.name = name;
    this.personality = personality;
  }

  public reset(startWaypointIndex = 1): void {
    this.waypointIndex = startWaypointIndex;
    this.lap = 1;
    this.finished = false;
    this.finishTimeMs = 0;
    this.stuckTimer = 0;
    this.reverseTimer = 0;
  }

  public computeInput(
    body: VehiclePhysicsBody,
    waypoints: Waypoint[],
    isLoop: boolean,
    totalLaps: number,
    elapsedMs: number,
    dt: number,
    laneOffset: number,
    paceMul = 1.0
  ): VehicleControlInput {
    const out = emptyVehicleInput();
    if (this.finished || waypoints.length === 0) {
      return out;
    }

    // Recovery if stuck against a wall
    if (body.speedKmh < 4) {
      this.stuckTimer += dt;
      if (this.stuckTimer > 2.2) {
        this.reverseTimer = 1.1;
        this.stuckTimer = 0;
      }
    } else {
      this.stuckTimer = 0;
    }
    if (this.reverseTimer > 0) {
      this.reverseTimer -= dt;
      out.brake = 0.85;
      out.steer = 0.55;
      return out;
    }

    const tune = PERSONALITY_TUNE[this.personality];
    const target = waypoints[this.waypointIndex % waypoints.length];
    const next = waypoints[(this.waypointIndex + 1) % waypoints.length];

    const dist = Math.hypot(target.x - body.x, target.z - body.z);
    if (dist < 18) {
      if (isLoop) {
        this.waypointIndex++;
        if (this.waypointIndex >= waypoints.length) {
          this.waypointIndex = 0;
          if (this.lap >= totalLaps) {
            this.finished = true;
            this.finishTimeMs = elapsedMs;
          } else {
            this.lap++;
          }
        }
      } else {
        if (this.waypointIndex >= waypoints.length - 1) {
          this.finished = true;
          this.finishTimeMs = elapsedMs;
        } else {
          this.waypointIndex++;
        }
      }
    }

    const activeWp = waypoints[this.waypointIndex % waypoints.length];
    const dx = activeWp.x - body.x;
    const dz = activeWp.z - body.z;
    const dirLen = Math.hypot(dx, dz) || 1;
    const perpX = -dz / dirLen;
    const perpZ = dx / dirLen;
    const aimX = activeWp.x + perpX * (laneOffset + tune.aggroOffset * 0.4);
    const aimZ = activeWp.z + perpZ * (laneOffset + tune.aggroOffset * 0.4);

    const desiredYaw = Math.atan2(aimX - body.x, aimZ - body.z);
    const angleDiff = normalizeAngle(desiredYaw - body.yaw);
    out.steer = clamp(angleDiff * 2.1, -1, 1);

    // Corner anticipation braking
    const ang1 = Math.atan2(activeWp.x - body.x, activeWp.z - body.z);
    const ang2 = Math.atan2(next.x - activeWp.x, next.z - activeWp.z);
    const turnSharpness = Math.abs(normalizeAngle(ang2 - ang1));

    let targetSpeedKmh = 215 * tune.speedFactor * clamp(paceMul, 0.9, 1.1);
    if (dist < 42 && turnSharpness > 0.45) {
      targetSpeedKmh = Math.max(68, (150 - turnSharpness * 75) / tune.brakeEarly);
    }
    if (Math.abs(angleDiff) > 0.5) {
      targetSpeedKmh = Math.min(targetSpeedKmh, 85);
    }

    if (body.speedKmh < targetSpeedKmh) {
      out.throttle = clamp((targetSpeedKmh - body.speedKmh) / 28, 0.35, 0.96);
    } else if (body.speedKmh > targetSpeedKmh + 14) {
      out.brake = 0.65;
    }

    return out;
  }

  public getProgressScore(body: VehiclePhysicsBody, waypoints: Waypoint[]): number {
    if (this.finished) return 1000000 - this.finishTimeMs * 0.001;
    const wp = waypoints[this.waypointIndex % waypoints.length];
    const dist = Math.hypot(wp.x - body.x, wp.z - body.z);
    return this.lap * 10000 + this.waypointIndex * 500 - dist;
  }
}
