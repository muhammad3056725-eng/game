import * as THREE from 'three';
import { damp, dampAngle } from '../utils/MathUtils';
import { CollisionSystem } from '../physics/CollisionSystem';
import { VehiclePhysicsBody } from '../physics/VehiclePhysics';

export class ChaseCamera {
  private currentPos = new THREE.Vector3(0, 4, -10);
  private currentLook = new THREE.Vector3(0, 1.5, 4);
  private currentYaw = 0;
  private initialized = false;

  public reset(body: VehiclePhysicsBody): void {
    this.currentYaw = body.yaw;
    this.currentPos.set(
      body.x - Math.sin(body.yaw) * 8.2,
      body.y + 3.4,
      body.z - Math.cos(body.yaw) * 8.2
    );
    this.currentLook.set(body.x, body.y + 1.2, body.z);
    this.initialized = true;
  }

  public update(
    camera: THREE.PerspectiveCamera,
    body: VehiclePhysicsBody,
    collisions: CollisionSystem,
    dt: number,
    isClose: boolean
  ): void {
    if (!this.initialized) this.reset(body);

    const speedRatio = Math.min(1, body.speedKmh / 260);
    const baseDist = isClose ? 5.8 : 7.8;
    const dist = baseDist + speedRatio * (isClose ? 1.1 : 1.9);
    const height = (isClose ? 2.15 : 2.95) + speedRatio * 0.35;

    // Follow yaw smoothly (lag slightly during drifts for dramatic cinematic feel)
    const yawLambda = body.isDrifting ? 3.4 : 6.2;
    this.currentYaw = dampAngle(this.currentYaw, body.yaw, yawLambda, dt);

    let targetX = body.x - Math.sin(this.currentYaw) * dist;
    let targetZ = body.z - Math.cos(this.currentYaw) * dist;
    const targetY = body.y + height;

    // Anti-clipping against buildings along ray from car to camera
    const steps = 4;
    for (let s = steps; s >= 1; s--) {
      const f = s / steps;
      const testX = body.x + (targetX - body.x) * f;
      const testZ = body.z + (targetZ - body.z) * f;
      if (collisions.isPointBlocked(testX, testZ, 1.4)) {
        targetX = body.x + (targetX - body.x) * Math.max(0.32, (s - 1) / steps);
        targetZ = body.z + (targetZ - body.z) * Math.max(0.32, (s - 1) / steps);
      }
    }

    this.currentPos.x = damp(this.currentPos.x, targetX, 9.5, dt);
    this.currentPos.y = damp(this.currentPos.y, targetY, 7.5, dt);
    this.currentPos.z = damp(this.currentPos.z, targetZ, 9.5, dt);

    // Subtle acceleration look-ahead
    const lookAhead = 4.2 + speedRatio * 6.5;
    const lx = body.x + Math.sin(body.yaw) * lookAhead;
    const lz = body.z + Math.cos(body.yaw) * lookAhead;
    const ly = body.y + 1.15;

    this.currentLook.x = damp(this.currentLook.x, lx, 12, dt);
    this.currentLook.y = damp(this.currentLook.y, ly, 10, dt);
    this.currentLook.z = damp(this.currentLook.z, lz, 12, dt);

    camera.position.copy(this.currentPos);
    camera.lookAt(this.currentLook);

    // Subtle dynamic FOV widening with speed
    const targetFov = (isClose ? 62 : 60) + speedRatio * 18;
    camera.fov = damp(camera.fov, targetFov, 5.0, dt);
    camera.updateProjectionMatrix();
  }
}
