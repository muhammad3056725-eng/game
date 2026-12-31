import * as THREE from 'three';
import { CameraMode, GarageCameraPreset } from '../game/types';
import { CollisionSystem } from '../physics/CollisionSystem';
import { VehiclePhysicsBody } from '../physics/VehiclePhysics';
import { damp } from '../utils/MathUtils';
import { VehicleInterior } from '../vehicles/VehicleInterior';
import { ChaseCamera } from './ChaseCamera';
import { CockpitCamera } from './CockpitCamera';

export const CAMERA_ORDER: CameraMode[] = [
  'chase',
  'closeChase',
  'hood',
  'bumper',
  'cockpit',
  'dash',
  'orbit',
  'cinematic',
];

export class CameraManager {
  public readonly camera: THREE.PerspectiveCamera;
  public mode: CameraMode = 'chase';
  public garagePreset: GarageCameraPreset = 'overview';

  private chase = new ChaseCamera();
  private cockpit = new CockpitCamera();

  // Separate Garage Orbit state from Driving Orbit state so dragging in one never breaks the other!
  private garageOrbitAngle = 0.68;
  private garageOrbitPitch = 0.24;
  private garageOrbitDistance = 6.8;
  private targetGarageAngle = 0.68;
  private targetGaragePitch = 0.24;
  private targetGarageDist = 6.8;

  private drivingOrbitYaw = 0.0;
  private drivingOrbitPitch = 0.22;
  private cinematicTime = 0;
  private farPlane = 1400;

  constructor(aspect: number) {
    this.camera = new THREE.PerspectiveCamera(62, aspect, 0.5, 2600);
  }

  public applyQuality(farPlane: number): void {
    this.farPlane = farPlane;
  }

  public setAspect(width: number, height: number): void {
    if (!Number.isFinite(width) || !Number.isFinite(height) || width <= 0 || height <= 0) return;
    this.camera.aspect = width / Math.max(1, height);
    this.camera.updateProjectionMatrix();
  }

  public cycleMode(): CameraMode {
    const idx = CAMERA_ORDER.indexOf(this.mode);
    this.setMode(CAMERA_ORDER[(idx + 1) % CAMERA_ORDER.length]);
    return this.mode;
  }

  public setMode(mode: CameraMode): void {
    this.mode = mode;
    // Reset camera up vector whenever leaving quaternion-tilted cockpit/mounted cameras
    if (!this.isMountedMode()) {
      this.camera.up.set(0, 1, 0);
    }
    if (mode === 'orbit') {
      this.drivingOrbitYaw = 0.0;
      this.drivingOrbitPitch = 0.22;
    }
  }

  public isInteriorMode(): boolean {
    return this.mode === 'cockpit' || this.mode === 'dash';
  }

  private isMountedMode(): boolean {
    return this.mode === 'hood' || this.mode === 'bumper' || this.mode === 'cockpit' || this.mode === 'dash';
  }

  public setGaragePreset(preset: GarageCameraPreset): void {
    this.garagePreset = preset;
    this.camera.up.set(0, 1, 0);
    if (preset === 'overview') {
      this.targetGarageAngle = 0.72;
      this.targetGaragePitch = 0.24;
      this.targetGarageDist = 6.8;
    } else if (preset === 'front') {
      this.targetGarageAngle = 0.36;
      this.targetGaragePitch = 0.14;
      this.targetGarageDist = 5.3;
    } else if (preset === 'rear') {
      this.targetGarageAngle = Math.PI - 0.42;
      this.targetGaragePitch = 0.16;
      this.targetGarageDist = 5.3;
    } else if (preset === 'wheels') {
      this.targetGarageAngle = 1.38;
      this.targetGaragePitch = 0.08;
      this.targetGarageDist = 3.7;
    } else if (preset === 'interior') {
      this.targetGarageAngle = 0.0;
      this.targetGaragePitch = 0.0;
    }
  }

  public snapToVehicle(body: VehiclePhysicsBody, pose?: { x: number; y: number; z: number; yaw: number }): void {
    const px = Number.isFinite(pose ? pose.x : body.x) ? (pose ? pose.x : body.x) : 0;
    const py = Number.isFinite(pose ? pose.y : body.y) ? (pose ? pose.y : body.y) : 0;
    const pz = Number.isFinite(pose ? pose.z : body.z) ? (pose ? pose.z : body.z) : 0;
    const yaw = Number.isFinite(pose ? pose.yaw : body.yaw) ? (pose ? pose.yaw : body.yaw) : 0;

    this.camera.up.set(0, 1, 0);
    this.chase.reset(body, pose);
    this.drivingOrbitYaw = 0;

    if (this.mode === 'chase' || this.mode === 'closeChase') {
      const carLen = Math.max(3.6, body.spec.length || 4.6);
      const carH = Math.max(1.2, body.spec.height || 1.4);
      const dist = this.mode === 'closeChase' ? Math.max(5.2, carLen * 1.18) : Math.max(6.8, carLen * 1.55);
      const h = this.mode === 'closeChase' ? carH * 1.18 + 0.55 : carH * 1.45 + 0.9;
      this.camera.position.set(px - Math.sin(yaw) * dist, py + h, pz - Math.cos(yaw) * dist);
      this.camera.lookAt(px + Math.sin(yaw) * 1.5, py + carH * 0.62, pz + Math.cos(yaw) * 1.5);
    } else if (this.mode === 'orbit' || this.mode === 'cinematic') {
      const dist = 6.8;
      this.camera.position.set(px - Math.sin(yaw) * dist, py + 2.4, pz - Math.cos(yaw) * dist);
      this.camera.lookAt(px, py + 0.9, pz);
    }
    this.camera.updateMatrixWorld(true);
  }

  public addGarageOrbitDelta(dx: number, dy: number): void {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    if (this.garagePreset === 'interior') {
      this.targetGarageAngle = Math.max(-1.05, Math.min(1.05, this.targetGarageAngle - dx * 0.0045));
      this.targetGaragePitch = Math.max(-0.42, Math.min(0.32, this.targetGaragePitch + dy * 0.004));
    } else {
      this.targetGarageAngle -= dx * 0.0055;
      this.targetGaragePitch = Math.max(0.06, Math.min(0.85, this.targetGaragePitch + dy * 0.0045));
    }
  }

  public addDrivingOrbitDelta(dx: number, dy: number): void {
    if (!Number.isFinite(dx) || !Number.isFinite(dy)) return;
    this.drivingOrbitYaw -= dx * 0.005;
    this.drivingOrbitPitch = Math.max(0.08, Math.min(0.75, this.drivingOrbitPitch + dy * 0.004));
  }

  public addImpactShake(intensity: number): void {
    this.chase.addImpactShake(intensity);
  }

  private setNearPlane(near: number): void {
    if (Math.abs(this.camera.near - near) > 0.01) {
      this.camera.near = near;
      this.camera.updateProjectionMatrix();
    }
  }

  public updateDriving(
    body: VehiclePhysicsBody,
    collisions: CollisionSystem,
    interior: VehicleInterior | null,
    dt: number,
    rideHeightOffset = 0,
    groundHeightAt?: (x: number, z: number) => number,
    pose?: { x: number; y: number; z: number; yaw: number }
  ): void {
    dt = Number.isFinite(dt) ? Math.min(0.16, Math.max(0.001, dt)) : 1 / 60;
    const inside = this.isInteriorMode();
    this.setNearPlane(inside ? 0.07 : 0.5);
    const targetFar = inside ? Math.min(1200, this.farPlane) : this.farPlane;
    if (Math.abs(this.camera.far - targetFar) > 1) {
      this.camera.far = targetFar;
      this.camera.updateProjectionMatrix();
    }

    const px = pose ? pose.x : body.x;
    const py = pose ? pose.y : body.y;
    const pz = pose ? pose.z : body.z;
    const yaw = pose ? pose.yaw : body.yaw;

    if (this.mode === 'chase') {
      this.camera.up.set(0, 1, 0);
      this.chase.update(this.camera, body, collisions, dt, false, groundHeightAt, pose);
    } else if (this.mode === 'closeChase') {
      this.camera.up.set(0, 1, 0);
      this.chase.update(this.camera, body, collisions, dt, true, groundHeightAt, pose);
    } else if (this.mode === 'hood' || this.mode === 'bumper' || this.mode === 'cockpit' || this.mode === 'dash') {
      this.cockpit.update(this.camera, body, interior, dt, this.mode, rideHeightOffset, pose);
    } else if (this.mode === 'orbit') {
      this.camera.up.set(0, 1, 0);
      const dist = 6.8;
      const orbitYaw = yaw + Math.PI + this.drivingOrbitYaw;
      const tx = px + Math.sin(orbitYaw) * Math.cos(this.drivingOrbitPitch) * dist;
      const tz = pz + Math.cos(orbitYaw) * Math.cos(this.drivingOrbitPitch) * dist;
      let ty = py + 0.9 + Math.sin(this.drivingOrbitPitch) * dist * 0.72;
      if (groundHeightAt) {
        const g = groundHeightAt(tx, tz);
        if (ty < g + 0.95) ty = g + 0.95;
      }
      const safeDt = Math.min(0.16, Math.max(0.001, dt));
      this.camera.position.x = damp(this.camera.position.x, tx, 12, safeDt);
      this.camera.position.y = damp(this.camera.position.y, ty, 12, safeDt);
      this.camera.position.z = damp(this.camera.position.z, tz, 12, safeDt);
      if (Math.hypot(this.camera.position.x - px, this.camera.position.y - py, this.camera.position.z - pz) > 18) {
        this.camera.position.set(tx, ty, tz);
      }
      this.camera.lookAt(px, py + 0.85, pz);
      const nextFov = damp(cameraFovFallback(this.camera.fov), 58, 5, safeDt);
      if (Math.abs(nextFov - this.camera.fov) > 0.05) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }
    } else {
      // Cinematic sweeping helicopter / trackside angle
      this.camera.up.set(0, 1, 0);
      this.cinematicTime += dt;
      const sweep = Math.sin(this.cinematicTime * 0.42) * 0.76;
      const angle = yaw + Math.PI + sweep;
      const dist = 8.4 + Math.cos(this.cinematicTime * 0.31) * 1.4;
      const tx = px + Math.sin(angle) * dist;
      const tz = pz + Math.cos(angle) * dist;
      let ty = py + 2.4 + Math.sin(this.cinematicTime * 0.27) * 0.9;
      if (groundHeightAt) {
        const g = groundHeightAt(tx, tz);
        if (ty < g + 1.2) ty = g + 1.2;
      }
      const safeDt = Math.min(0.16, Math.max(0.001, dt));
      this.camera.position.x = damp(this.camera.position.x, tx, 6.5, safeDt);
      this.camera.position.y = damp(this.camera.position.y, ty, 6.5, safeDt);
      this.camera.position.z = damp(this.camera.position.z, tz, 6.5, safeDt);
      if (Math.hypot(this.camera.position.x - px, this.camera.position.y - py, this.camera.position.z - pz) > 22) {
        this.camera.position.set(tx, ty, tz);
      }
      this.camera.lookAt(px, py + 0.95, pz);
      const nextFov = damp(cameraFovFallback(this.camera.fov), 54, 4, safeDt);
      if (Math.abs(nextFov - this.camera.fov) > 0.05) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }
    }
  }

  public updateShowcase(
    center: THREE.Vector3,
    dt: number,
    autoRotate: boolean,
    distance = 6.8,
    interior?: VehicleInterior | null,
    isInteriorView = false,
    vehicleYaw = 0,
    rideHeightOffset = 0
  ): void {
    dt = Number.isFinite(dt) ? Math.min(0.16, Math.max(0.001, dt)) : 1 / 60;
    if (!Number.isFinite(distance) || distance <= 0) distance = 6.8;
    this.camera.up.set(0, 1, 0);
    if (isInteriorView && interior) {
      this.setNearPlane(0.06);
      const sinY = Math.sin(vehicleYaw);
      const cosY = Math.cos(vehicleYaw);
      const eye = interior.driverEyeLocal;
      const lx = eye.x;
      const ly = eye.y + rideHeightOffset;
      const lz = eye.z - 0.1;

      const tx = center.x + cosY * lx + sinY * lz;
      const ty = center.y + ly;
      const tz = center.z - sinY * lx + cosY * lz;
      this.camera.position.x = damp(this.camera.position.x, tx, 8, dt);
      this.camera.position.y = damp(this.camera.position.y, ty, 8, dt);
      this.camera.position.z = damp(this.camera.position.z, tz, 8, dt);

      const lookLocal = interior.interiorLookTarget;
      const yawPan = this.targetGarageAngle;
      const dlx = lookLocal.x + Math.sin(yawPan) * 0.75;
      const dly = lookLocal.y + rideHeightOffset - this.targetGaragePitch * 0.45;
      const dlz = lookLocal.z + Math.cos(yawPan) * 0.55;
      this.camera.lookAt(
        center.x + cosY * dlx + sinY * dlz,
        center.y + dly,
        center.z - sinY * dlx + cosY * dlz
      );
      const nextFov = damp(cameraFovFallback(this.camera.fov), 66, 6, dt);
      if (Math.abs(nextFov - this.camera.fov) > 0.05) {
        this.camera.fov = nextFov;
        this.camera.updateProjectionMatrix();
      }
      return;
    }

    this.setNearPlane(0.25);
    if (autoRotate) {
      this.targetGarageAngle += dt * 0.24;
    }
    this.garageOrbitAngle = damp(this.garageOrbitAngle, this.targetGarageAngle, 6, dt);
    this.garageOrbitPitch = damp(this.garageOrbitPitch, this.targetGaragePitch, 6, dt);
    this.garageOrbitDistance = damp(
      this.garageOrbitDistance,
      this.garagePreset === 'overview' ? distance : this.targetGarageDist,
      5,
      dt
    );

    const cx =
      center.x + Math.sin(this.garageOrbitAngle) * Math.cos(this.garageOrbitPitch) * this.garageOrbitDistance;
    const cy = center.y + 0.85 + Math.sin(this.garageOrbitPitch) * this.garageOrbitDistance * 0.65;
    const cz =
      center.z + Math.cos(this.garageOrbitAngle) * Math.cos(this.garageOrbitPitch) * this.garageOrbitDistance;

    this.camera.position.x = damp(this.camera.position.x, cx, 7, dt);
    this.camera.position.y = damp(this.camera.position.y, cy, 7, dt);
    this.camera.position.z = damp(this.camera.position.z, cz, 7, dt);
    this.camera.lookAt(center.x, center.y + (this.garagePreset === 'wheels' ? 0.45 : 0.78), center.z);
    const nextFov = damp(cameraFovFallback(this.camera.fov), this.garagePreset === 'wheels' ? 38 : 45, 5, dt);
    if (Math.abs(nextFov - this.camera.fov) > 0.05) {
      this.camera.fov = nextFov;
      this.camera.updateProjectionMatrix();
    }
  }
}

function cameraFovFallback(v: number): number {
  return Number.isFinite(v) ? v : 58;
}
