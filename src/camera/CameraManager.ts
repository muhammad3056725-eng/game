import * as THREE from 'three';
import { CameraMode } from '../game/types';
import { CollisionSystem } from '../physics/CollisionSystem';
import { VehiclePhysicsBody } from '../physics/VehiclePhysics';
import { damp } from '../utils/MathUtils';
import { ChaseCamera } from './ChaseCamera';
import { CockpitCamera } from './CockpitCamera';

const CAMERA_ORDER: CameraMode[] = ['chase', 'closeChase', 'hood', 'cockpit', 'cinematic'];

export class CameraManager {
  public readonly camera: THREE.PerspectiveCamera;
  public mode: CameraMode = 'chase';
  private chase = new ChaseCamera();
  private cockpit = new CockpitCamera();
  private orbitAngle = 0.65;
  private orbitPitch = 0.26;
  private orbitDistance = 7.2;
  private targetOrbitAngle = 0.65;
  private cinematicTime = 0;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.25, 1800);
  }

  public setAspect(width: number, height: number): void {
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  public cycleMode(): CameraMode {
    const idx = CAMERA_ORDER.indexOf(this.mode);
    this.mode = CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length];
    return this.mode;
  }

  public setMode(mode: CameraMode): void {
    this.mode = mode;
  }

  public snapToVehicle(body: VehiclePhysicsBody): void {
    this.chase.reset(body);
  }

  public addGarageOrbitDelta(dx: number, dy: number): void {
    this.targetOrbitAngle -= dx * 0.008;
    this.orbitPitch = Math.max(0.12, Math.min(0.85, this.orbitPitch + dy * 0.006));
  }

  public updateDriving(
    body: VehiclePhysicsBody,
    collisions: CollisionSystem,
    dt: number
  ): void {
    if (this.mode === 'chase') {
      this.chase.update(this.camera, body, collisions, dt, false);
    } else if (this.mode === 'closeChase') {
      this.chase.update(this.camera, body, collisions, dt, true);
    } else if (this.mode === 'hood') {
      this.cockpit.update(this.camera, body, dt, true);
    } else if (this.mode === 'cockpit') {
      this.cockpit.update(this.camera, body, dt, false);
    } else {
      // Cinematic sweeping angle
      this.cinematicTime += dt;
      const sweep = Math.sin(this.cinematicTime * 0.42) * 0.72;
      const angle = body.yaw + Math.PI + sweep;
      const dist = 8.4 + Math.cos(this.cinematicTime * 0.31) * 1.4;
      const tx = body.x + Math.sin(angle) * dist;
      const tz = body.z + Math.cos(angle) * dist;
      const ty = body.y + 2.6 + Math.sin(this.cinematicTime * 0.27) * 0.9;
      this.camera.position.x = damp(this.camera.position.x, tx, 4.5, dt);
      this.camera.position.y = damp(this.camera.position.y, ty, 4.5, dt);
      this.camera.position.z = damp(this.camera.position.z, tz, 4.5, dt);
      this.camera.lookAt(body.x, body.y + 0.95, body.z);
      this.camera.fov = damp(this.camera.fov, 54, 4, dt);
      this.camera.updateProjectionMatrix();
    }
  }

  public updateShowcase(
    center: THREE.Vector3,
    dt: number,
    autoRotate: boolean,
    distance = 7.2
  ): void {
    if (autoRotate) {
      this.targetOrbitAngle += dt * 0.24;
    }
    this.orbitAngle = damp(this.orbitAngle, this.targetOrbitAngle, 6, dt);
    this.orbitDistance = damp(this.orbitDistance, distance, 5, dt);

    const cx = center.x + Math.sin(this.orbitAngle) * Math.cos(this.orbitPitch) * this.orbitDistance;
    const cy = center.y + 1.05 + Math.sin(this.orbitPitch) * this.orbitDistance * 0.65;
    const cz = center.z + Math.cos(this.orbitAngle) * Math.cos(this.orbitPitch) * this.orbitDistance;

    this.camera.position.x = damp(this.camera.position.x, cx, 7, dt);
    this.camera.position.y = damp(this.camera.position.y, cy, 7, dt);
    this.camera.position.z = damp(this.camera.position.z, cz, 7, dt);
    this.camera.lookAt(center.x, center.y + 0.85, center.z);
    this.camera.fov = damp(this.camera.fov, 46, 5, dt);
    this.camera.updateProjectionMatrix();
  }
}
