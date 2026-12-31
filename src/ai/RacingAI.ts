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
  private reverseAttempts = 0;
  private respawnRequested = false;
  private noProgressTimer = 0;
  private bestDistToTarget = Number.POSITIVE_INFINITY;
  private fastTimer = 0;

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
    this.reverseAttempts = 0;
    this.respawnRequested = false;
    this.noProgressTimer = 0;
    this.bestDistToTarget = Number.POSITIVE_INFINITY;
    this.fastTimer = 0;
  }

  /** True once when recovery has failed and RaceManager should respawn us. */
  public consumeRespawnRequest(): boolean {
    const requested = this.respawnRequested;
    this.respawnRequested = false;
    return requested;
  }

  /** Called by RaceManager after it has teleported the body back on route. */
  public onRespawned(): void {
    this.stuckTimer = 0;
    this.reverseTimer = 0;
    this.reverseAttempts = 0;
    this.respawnRequested = false;
    this.noProgressTimer = 0;
    this.bestDistToTarget = Number.POSITIVE_INFINITY;
    this.fastTimer = 0;
  }

  public computeInput(
    body: VehiclePhysicsBody,
    waypoints: Waypoint[],
    isLoop: boolean,
    totalLaps: number,
    elapsedMs: number,
    dt: number,
    laneOffset: number,
    paceMul = 1.0,
    rivals: Array<{ x: number; z: number; speedKmh: number }> = []
  ): VehicleControlInput {
    const out = emptyVehicleInput();
    const safeDt = Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0;
    if (this.finished || waypoints.length === 0) {
      return out;
    }
    // A non-finite body can never recover by driving; ask for a respawn.
    if (!Number.isFinite(body.x) || !Number.isFinite(body.z) || !Number.isFinite(body.yaw)) {
      this.respawnRequested = true;
      return out;
    }

    // Recovery if stuck against a wall: reverse out twice (alternating
    // lock); if that still fails, respawn on route instead of cycling
    // reverse-into-the-same-wall forever.
    if (body.speedKmh < 4) {
      this.stuckTimer += safeDt;
      if (this.stuckTimer > 2.2) {
        this.stuckTimer = 0;
        if (this.reverseAttempts >= 2) {
          this.respawnRequested = true;
          return out;
        }
        this.reverseAttempts++;
        this.reverseTimer = 1.1;
      }
    } else {
      this.stuckTimer = 0;
      // Only sustained clean running clears recovery attempts; briefly
      // exceeding 25 km/h on the way back into the same wall must not.
      if (body.speedKmh > 25) {
        this.fastTimer += safeDt;
        if (this.fastTimer > 3) this.reverseAttempts = 0;
      } else {
        this.fastTimer = 0;
      }
    }
    if (this.reverseTimer > 0) {
      this.reverseTimer -= safeDt;
      out.brake = 0.85;
      out.steer = this.reverseAttempts % 2 === 0 ? -0.55 : 0.55;
      return out;
    }

    const tune = PERSONALITY_TUNE[this.personality];
    const laps = Number.isFinite(totalLaps) ? Math.max(1, Math.floor(totalLaps)) : 1;
    this.waypointIndex =
      ((Math.floor(this.waypointIndex) % waypoints.length) + waypoints.length) % waypoints.length;
    const target = waypoints[this.waypointIndex];

    let dist = Math.hypot(target.x - body.x, target.z - body.z);
    if (dist < 18) {
      if (isLoop) {
        // Lap/finish only at waypoint 0; passing the last waypoint just
        // arms waypoint 0 as the next target (mirrors CheckpointSystem).
        if (this.waypointIndex === 0) {
          if (this.lap >= laps) {
            this.finished = true;
            this.finishTimeMs = Number.isFinite(elapsedMs) ? elapsedMs : 0;
          } else {
            this.lap++;
            this.waypointIndex = waypoints.length > 1 ? 1 : 0;
          }
        } else {
          this.waypointIndex = (this.waypointIndex + 1) % waypoints.length;
        }
      } else {
        if (this.waypointIndex >= waypoints.length - 1) {
          this.finished = true;
          this.finishTimeMs = Number.isFinite(elapsedMs) ? elapsedMs : 0;
        } else {
          this.waypointIndex++;
        }
      }
      this.noProgressTimer = 0;
      this.bestDistToTarget = Number.POSITIVE_INFINITY;
      if (this.finished) return out;
      // Re-measure against the NEW target: braking/aim below must not use
      // the distance (or corner) of the waypoint just passed.
      const newTarget = waypoints[this.waypointIndex];
      dist = Math.hypot(newTarget.x - body.x, newTarget.z - body.z);
    }

    // Moving but making no progress (circling, wedged at speed, spun
    // facing a wall and creeping): respawn rather than lose the race.
    if (dist < this.bestDistToTarget - 3) {
      this.bestDistToTarget = dist;
      this.noProgressTimer = 0;
    } else if (body.speedKmh >= 4) {
      this.noProgressTimer += safeDt;
      if (this.noProgressTimer > 14) {
        this.respawnRequested = true;
        return out;
      }
    }
    const next = waypoints[(this.waypointIndex + 1) % waypoints.length];

    const activeWp = waypoints[this.waypointIndex % waypoints.length];
    const dx = activeWp.x - body.x;
    const dz = activeWp.z - body.z;
    const dirLen = Math.hypot(dx, dz) || 1;
    const perpX = -dz / dirLen;
    const perpZ = dx / dirLen;
    // Phase 5 overtaking: nearest rival ahead in our lane shifts the aim
    // point to the free side; very close + slower also lifts throttle.
    let overtakeShift = 0; let liftThrottle = false; let brakeForRival = false;
    const fwdX = Math.sin(body.yaw), fwdZ = Math.cos(body.yaw);
    const rightX = Math.cos(body.yaw), rightZ = -Math.sin(body.yaw);
    for (const r of rivals) {
      if (!Number.isFinite(r.x) || !Number.isFinite(r.z)) continue;
      const rx = r.x - body.x, rz = r.z - body.z;
      const ahead = rx * fwdX + rz * fwdZ;
      const lat = rx * rightX + rz * rightZ;
      if (ahead > 3 && ahead < 20 && Math.abs(lat) < 3.2) {
        overtakeShift = (lat >= 0 ? -3.6 : 3.6) * (this.personality === 'aggressive' ? 1.15 : 1);
        if (ahead < 10 && r.speedKmh < body.speedKmh - 8) liftThrottle = true;
        if (ahead < 6.5 && r.speedKmh < body.speedKmh - 25) brakeForRival = true;
        break;
      }
    }
    const aimX = activeWp.x + perpX * (laneOffset + tune.aggroOffset * 0.4 + overtakeShift);
    const aimZ = activeWp.z + perpZ * (laneOffset + tune.aggroOffset * 0.4 + overtakeShift);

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

    if (brakeForRival) { out.brake = Math.max(out.brake, 0.45); }
    else if (liftThrottle) { out.throttle = Math.min(out.throttle, 0.3); }
    if (body.speedKmh < targetSpeedKmh && !brakeForRival && !liftThrottle) {
      out.throttle = clamp((targetSpeedKmh - body.speedKmh) / 28, 0.35, 0.96);
    } else if (body.speedKmh > targetSpeedKmh + 14) {
      out.brake = 0.65;
    }

    return out;
  }

  public getProgressScore(body: VehiclePhysicsBody, waypoints: Waypoint[]): number {
    if (this.finished) return 1000000 - this.finishTimeMs * 0.001;
    if (waypoints.length === 0) return 0;
    const idx = ((this.waypointIndex % waypoints.length) + waypoints.length) % waypoints.length;
    const wp = waypoints[idx];
    const dist = Math.hypot(wp.x - body.x, wp.z - body.z);
    // Waypoint 0 is the END of a lap, not its start: it must score after
    // the last waypoint of the same lap. Clamp the distance term so a
    // long segment cannot outweigh a whole waypoint of progress.
    const effectiveIdx = idx === 0 ? waypoints.length : idx;
    return (this.lap - 1) * 10000 + effectiveIdx * 500 - Math.min(499, Number.isFinite(dist) ? dist : 499);
  }
}
