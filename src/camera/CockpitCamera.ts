import * as THREE from 'three';
import { damp } from '../utils/MathUtils';
import { VehiclePhysicsBody } from '../physics/VehiclePhysics';
import { VehicleInterior } from '../vehicles/VehicleInterior';

export type MountedCamKind = 'hood' | 'bumper' | 'cockpit' | 'dash';

export class CockpitCamera {
  private lookOffsetX = 0;
  private headBobY = 0;
  private headBobZ = 0;
  private rootEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private bodyEuler = new THREE.Euler(0, 0, 0, 'YXZ');
  private rootQuat = new THREE.Quaternion();
  private bodyQuat = new THREE.Quaternion();
  private totalQuat = new THREE.Quaternion();
  private localEye = new THREE.Vector3();
  private localLook = new THREE.Vector3();
  private worldEye = new THREE.Vector3();
  private worldLook = new THREE.Vector3();
  private worldUp = new THREE.Vector3();

  public update(
    camera: THREE.PerspectiveCamera,
    body: VehiclePhysicsBody,
    interior: VehicleInterior | null,
    dt: number,
    kind: MountedCamKind,
    rideHeightOffset = 0,
    pose?: { x: number; y: number; z: number; yaw: number }
  ): void {
    // A NaN dt would poison lookOffset/headBob permanently via damp().
    dt = Number.isFinite(dt) ? Math.min(0.16, Math.max(0.001, dt)) : 1 / 60;
    rideHeightOffset = Number.isFinite(rideHeightOffset) ? rideHeightOffset : 0;
    const spec = body.spec;
    const px = Number.isFinite(pose ? pose.x : body.x) ? (pose ? pose.x : body.x) : 0;
    const py = Number.isFinite(pose ? pose.y : body.y) ? (pose ? pose.y : body.y) : 0;
    const pz = Number.isFinite(pose ? pose.z : body.z) ? (pose ? pose.z : body.z) : 0;
    const yaw = Number.isFinite(pose ? pose.yaw : body.yaw) ? (pose ? pose.yaw : body.yaw) : 0;

    // Subtle real driver head inertia (steering apex look + braking/accel dip)
    const targetLook = kind === 'cockpit' || kind === 'dash' ? body.steerAngle * 2.4 : 0;
    this.lookOffsetX = damp(this.lookOffsetX, targetLook, 6.5, dt);
    const targetBobY =
      kind === 'cockpit'
        ? Math.sin(performance.now() * 0.015) * Math.min(0.005, body.speedKmh * 0.000025)
        : 0;
    this.headBobY = damp(this.headBobY, targetBobY, 10, dt);
    this.headBobZ = damp(this.headBobZ, body.brakeApplied * -0.025 + body.throttleApplied * 0.018, 8, dt);

    let lx = 0;
    let ly = spec.height * 0.65;
    let lz = spec.length * 0.14;
    let lookDrop = 0.42;

    if (kind === 'bumper') {
      lx = 0;
      ly = 0.44;
      lz = spec.length * 0.49;
      lookDrop = 0.06;
    } else if (kind === 'hood') {
      lx = 0;
      ly = spec.height * 0.72;
      lz = spec.length * 0.12;
      lookDrop = 0.36;
    } else if (kind === 'dash') {
      if (interior) {
        lx = interior.dashCamLocal.x;
        ly = interior.dashCamLocal.y;
        lz = interior.dashCamLocal.z;
      } else {
        lx = spec.width * 0.17;
        ly = spec.height * 0.78;
        lz = 0.24;
      }
      lookDrop = 0.3;
    } else {
      // Real driver eye cockpit view inside each brand's sculpted cabin
      if (interior) {
        lx = interior.driverEyeLocal.x;
        ly = interior.driverEyeLocal.y + this.headBobY;
        lz = interior.driverEyeLocal.z + this.headBobZ;
      } else {
        lx = spec.width * 0.17;
        ly = spec.height * 0.8;
        lz = -0.18;
      }
      lookDrop = 0.42;
    }

    // Build exact chassis world quaternion matching VehicleMesh (root ground slope + body roll/pitch)
    this.rootEuler.set(body.groundPitchRad, yaw, body.groundRollRad, 'YXZ');
    this.bodyEuler.set(body.pitchRad, 0, body.rollRad, 'YXZ');
    this.rootQuat.setFromEuler(this.rootEuler);
    this.bodyQuat.setFromEuler(this.bodyEuler);
    this.totalQuat.copy(this.rootQuat).multiply(this.bodyQuat);

    this.localEye.set(lx, ly + rideHeightOffset, lz);
    this.worldEye.copy(this.localEye).applyQuaternion(this.totalQuat);
    this.worldEye.x += px;
    this.worldEye.y += py;
    this.worldEye.z += pz;

    const lookDist = kind === 'cockpit' ? 24 : 28;
    this.localLook.set(lx + this.lookOffsetX, ly + rideHeightOffset - lookDrop, lz + lookDist);
    this.worldLook.copy(this.localLook).applyQuaternion(this.totalQuat);
    this.worldLook.x += px;
    this.worldLook.y += py;
    this.worldLook.z += pz;

    this.worldUp.set(0, 1, 0).applyQuaternion(this.totalQuat).normalize();
    camera.up.copy(this.worldUp);
    camera.position.copy(this.worldEye);
    camera.lookAt(this.worldLook);

    const speedRatio = Math.min(1, (Number.isFinite(body.speedKmh) ? body.speedKmh : 0) / 280);
    const baseFov = kind === 'bumper' ? 76 : kind === 'hood' ? 68 : kind === 'dash' ? 66 : 70;
    const targetFov = baseFov + speedRatio * (kind === 'bumper' ? 14 : 11);
    const nextFov = damp(Number.isFinite(camera.fov) ? camera.fov : baseFov, targetFov, 6, dt);
    if (Math.abs(nextFov - camera.fov) > 0.05) {
      camera.fov = nextFov;
      camera.updateProjectionMatrix();
    }
  }
}
