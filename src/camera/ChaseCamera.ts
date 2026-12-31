import * as THREE from 'three';
import { clamp, damp, dampAngle } from '../utils/MathUtils';
import { CollisionSystem } from '../physics/CollisionSystem';
import { VehiclePhysicsBody } from '../physics/VehiclePhysics';

export interface ChasePose {
  x: number;
  y: number;
  z: number;
  yaw: number;
}

export class ChaseCamera {
  private currentPos = new THREE.Vector3(0, 4, -10);
  private currentLook = new THREE.Vector3(0, 1.5, 4);
  private currentYaw = 0;
  private initialized = false;
  private impactShake = 0;
  private readonly _toCam = new THREE.Vector3();

  public addImpactShake(amount: number): void {
    if (!Number.isFinite(amount)) return;
    this.impactShake = Math.min(0.45, Math.max(this.impactShake, amount));
  }

  private isValidVec(v: THREE.Vector3): boolean {
    return Number.isFinite(v.x) && Number.isFinite(v.y) && Number.isFinite(v.z);
  }

  public reset(body: VehiclePhysicsBody, pose?: ChasePose): void {
    const px = pose ? pose.x : body.x;
    const py = pose ? pose.y : body.y;
    const pz = pose ? pose.z : body.z;
    const yaw = pose ? pose.yaw : body.yaw;

    const safeX = Number.isFinite(px) ? px : 0;
    const safeY = Number.isFinite(py) ? py : 0;
    const safeZ = Number.isFinite(pz) ? pz : 0;
    const safeYaw = Number.isFinite(yaw) ? yaw : 0;

    const carH = Math.max(1.2, body.spec.height || 1.4);
    const baseDist = Math.max(6.8, (body.spec.length || 4.6) * 1.55);

    this.currentYaw = safeYaw;
    this.currentPos.set(
      safeX - Math.sin(safeYaw) * baseDist,
      safeY + carH * 1.45 + 0.9,
      safeZ - Math.cos(safeYaw) * baseDist
    );
    this.currentLook.set(
      safeX + Math.sin(safeYaw) * 1.8,
      safeY + carH * 0.62,
      safeZ + Math.cos(safeYaw) * 1.8
    );
    this.initialized = true;
  }

  public update(
    camera: THREE.PerspectiveCamera,
    body: VehiclePhysicsBody,
    collisions: CollisionSystem,
    dt: number,
    isClose: boolean,
    groundHeightAt?: (x: number, z: number) => number,
    pose?: ChasePose
  ): void {
    const px = pose ? pose.x : body.x;
    const py = pose ? pose.y : body.y;
    const pz = pose ? pose.z : body.z;
    const yaw = pose ? pose.yaw : body.yaw;

    if (
      !this.initialized ||
      !Number.isFinite(px) ||
      !Number.isFinite(py) ||
      !Number.isFinite(pz) ||
      !Number.isFinite(yaw) ||
      !this.isValidVec(this.currentPos) ||
      !this.isValidVec(this.currentLook) ||
      !Number.isFinite(this.currentYaw)
    ) {
      this.reset(body, pose);
      camera.position.copy(this.currentPos);
      camera.lookAt(this.currentLook);
      camera.updateMatrixWorld(true);
      return;
    }

    // Clamp dt safely so huge hitches never break damping math, yet stay
    // responsive at 5-15 FPS. clamp(NaN) is NaN, so guard finiteness first.
    const safeDt = clamp(Number.isFinite(dt) ? dt : 1 / 60, 0.001, 0.16);
    const lowFpsBoost = safeDt > 0.045 ? 1.55 : 1.0;

    const speedRatio = clamp((Number.isFinite(body.speedKmh) ? body.speedKmh : 0) / 260, 0, 1);
    const carLen = Math.max(3.6, body.spec.length || 4.6);
    const carH = Math.max(1.2, body.spec.height || 1.4);

    const baseDist = isClose ? Math.max(5.2, carLen * 1.18) : Math.max(6.8, carLen * 1.55);
    const dist = baseDist + speedRatio * (isClose ? 0.85 : 1.45);
    const height = (isClose ? carH * 1.18 + 0.55 : carH * 1.45 + 0.9) + speedRatio * 0.25;

    // Follow yaw tightly (slightly looser during drifts, faster at low FPS so car stays centered)
    const yawLambda = (body.isDrifting ? 5.2 : 9.5) * lowFpsBoost;
    this.currentYaw = dampAngle(this.currentYaw, yaw, yawLambda, safeDt);

    // If vehicle yaw snapped (teleport/reset/sharp spin at low FPS), hard-recenter behind car
    const yawDiff = Math.abs(Math.atan2(Math.sin(yaw - this.currentYaw), Math.cos(yaw - this.currentYaw)));
    if (yawDiff > 1.85) {
      this.currentYaw = yaw;
    }

    let desiredX = px - Math.sin(this.currentYaw) * dist;
    let desiredZ = pz - Math.cos(this.currentYaw) * dist;
    let desiredY = py + height;

    // Single-pass outward ray check (avoid walls between car and camera without collapsing inside the car)
    let bestFrac = 1.0;
    const steps = 6;
    for (let s = 1; s <= steps; s++) {
      const f = s / steps;
      const testX = px + (desiredX - px) * f;
      const testZ = pz + (desiredZ - pz) * f;
      if (collisions.isPointBlocked(testX, testZ, 0.95)) {
        bestFrac = Math.max(0.55, (s - 1) / steps);
        // Lift camera slightly when pulling forward near a wall so the car stays fully framed
        desiredY += 0.95 * (1 - bestFrac);
        break;
      }
    }

    const targetX = px + (desiredX - px) * bestFrac;
    const targetZ = pz + (desiredZ - pz) * bestFrac;
    let targetY = desiredY;

    // Never clip below hills/crests between camera and car
    if (groundHeightAt) {
      const camGround = groundHeightAt(targetX, targetZ);
      const midGround = groundHeightAt((targetX + px) * 0.5, (targetZ + pz) * 0.5);
      const minClearY = Math.max(camGround + 1.35, midGround + 1.55);
      if (targetY < minClearY) {
        targetY = minClearY;
      }
    }

    const posLambda = 13.5 * lowFpsBoost;
    this.currentPos.x = damp(this.currentPos.x, targetX, posLambda, safeDt);
    this.currentPos.y = damp(this.currentPos.y, targetY, 10.5 * lowFpsBoost, safeDt);
    this.currentPos.z = damp(this.currentPos.z, targetZ, posLambda, safeDt);

    // HARD TETHER: Guarantee camera can NEVER stay stuck at spawn, drift out of range, or dive inside car
    this._toCam.set(this.currentPos.x - px, 0, this.currentPos.z - pz);
    const horizDist = this._toCam.length();
    const maxAllowedDist = dist * bestFrac + 2.4;
    // When a wall pulled the camera in (bestFrac < 1), the minimum tether
    // must not push it back out into that wall.
    const minAllowedDist = Math.min(Math.max(3.4, carLen * 0.78), dist * bestFrac);

    if (horizDist > maxAllowedDist * 1.85 || horizDist < 0.05) {
      // Instant snap if massively desynced (e.g. teleport, spawn hitch, extreme low FPS)
      this.currentPos.set(targetX, targetY, targetZ);
      this.currentYaw = yaw;
    } else if (horizDist > maxAllowedDist) {
      this._toCam.multiplyScalar(maxAllowedDist / horizDist);
      this.currentPos.x = px + this._toCam.x;
      this.currentPos.z = pz + this._toCam.z;
    } else if (horizDist < minAllowedDist) {
      this._toCam.multiplyScalar(minAllowedDist / horizDist);
      this.currentPos.x = px + this._toCam.x;
      this.currentPos.z = pz + this._toCam.z;
    }

    // Second-pass terrain floor check on actual clamped position
    if (groundHeightAt) {
      const actualGround = groundHeightAt(this.currentPos.x, this.currentPos.z);
      if (this.currentPos.y < actualGround + 1.2) {
        this.currentPos.y = actualGround + 1.2;
      }
    }

    // High-speed / nitro micro-vibration + decaying collision/landing punch
    this.impactShake = Math.max(0, this.impactShake - safeDt * 1.45);
    const speedShake =
      safeDt < 0.05
        ? Math.max(0, speedRatio - 0.55) * 0.022 + (body.nitroActive ? 0.032 : 0)
        : 0;
    const shakeAmt = speedShake + this.impactShake;
    const t = performance.now() * 0.042;
    const shakeX = shakeAmt > 0 ? Math.sin(t) * shakeAmt : 0;
    const shakeY = shakeAmt > 0 ? Math.cos(t * 1.37) * shakeAmt * 0.65 : 0;

    // Look directly at the car center + mild forward lead so the car is ALWAYS framed clearly
    const lookLead = body.forwardSpeed < -1.5 ? 0.5 : clamp(1.2 + speedRatio * 2.2, 1.0, 3.6);
    const lx = px + Math.sin(yaw) * lookLead;
    const lz = pz + Math.cos(yaw) * lookLead;
    const ly = py + carH * 0.62;

    this.currentLook.x = damp(this.currentLook.x, lx, 16 * lowFpsBoost, safeDt);
    this.currentLook.y = damp(this.currentLook.y, ly, 12 * lowFpsBoost, safeDt);
    this.currentLook.z = damp(this.currentLook.z, lz, 16 * lowFpsBoost, safeDt);

    // Keep look target tightly anchored near the car even after extreme FPS spikes
    const lookDrift = Math.hypot(this.currentLook.x - lx, this.currentLook.z - lz);
    if (lookDrift > 4.5) {
      this.currentLook.set(lx, ly, lz);
    }

    camera.position.set(this.currentPos.x + shakeX, this.currentPos.y + shakeY, this.currentPos.z);
    camera.lookAt(this.currentLook);

    // Dynamic FOV widening with speed + thrilling nitro/slipstream/launch punch
    const nitroFov = body.nitroActive ? 9 : body.slipstreamActive ? 4 : 0;
    const targetFov = (isClose ? 62 : 60) + speedRatio * 14 + nitroFov;
    const currentFov = Number.isFinite(camera.fov) ? camera.fov : 60;
    const nextFov = damp(currentFov, targetFov, body.nitroActive ? 8 : 6, safeDt);
    if (Math.abs(nextFov - camera.fov) > 0.05) {
      camera.fov = nextFov;
      camera.updateProjectionMatrix();
    }
  }
}
