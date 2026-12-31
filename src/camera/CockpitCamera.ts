import * as THREE from 'three';
import { damp } from '../utils/MathUtils';
import { VehiclePhysicsBody } from '../physics/VehiclePhysics';

export class CockpitCamera {
  public update(
    camera: THREE.PerspectiveCamera,
    body: VehiclePhysicsBody,
    dt: number,
    isHood: boolean
  ): void {
    const sinY = Math.sin(body.yaw);
    const cosY = Math.cos(body.yaw);
    const spec = body.spec;

    const localY = isHood ? spec.wheelRadius + spec.height * 0.62 : spec.wheelRadius + spec.height * 0.8;
    const localZ = isHood ? spec.length * 0.22 : -0.14;
    const localX = isHood ? 0 : 0.32; // driver side

    const camX = body.x + cosY * localX + sinY * localZ;
    const camZ = body.z - sinY * localX + cosY * localZ;
    const camY = body.y + localY;

    camera.position.set(camX, camY, camZ);

    const lookDist = 28;
    const lx = camX + sinY * lookDist;
    const lz = camZ + cosY * lookDist;
    const ly = camY - (isHood ? 0.5 : 0.28) - body.groundPitchRad * 8;
    camera.lookAt(lx, ly, lz);

    const speedRatio = Math.min(1, body.speedKmh / 260);
    const targetFov = (isHood ? 66 : 68) + speedRatio * 14;
    camera.fov = damp(camera.fov, targetFov, 6, dt);
    camera.updateProjectionMatrix();
  }
}
