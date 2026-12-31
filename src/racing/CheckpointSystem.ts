import * as THREE from 'three';
import { TerrainSystem } from '../world/Terrain';
import { Waypoint } from './RaceEvent';

export class CheckpointSystem {
  private group = new THREE.Group();
  private gateMesh: THREE.Group;
  private beaconRing: THREE.Mesh;
  private waypoints: Waypoint[] = [];
  private isLoop = false;
  public currentIndex = 0;
  public currentLap = 1;
  public totalLaps = 1;
  private readonly terrain: TerrainSystem;
  private readonly gateRadius = 15;

  constructor(scene: THREE.Scene, terrain: TerrainSystem) {
    this.terrain = terrain;
    this.gateMesh = new THREE.Group();

    const postMat = new THREE.MeshStandardMaterial({
      color: 0xf59e0b,
      emissive: 0xf59e0b,
      emissiveIntensity: 1.4,
      roughness: 0.25,
    });
    const bannerMat = new THREE.MeshBasicMaterial({
      color: 0xf59e0b,
      transparent: true,
      opacity: 0.55,
      side: THREE.DoubleSide,
      depthWrite: false,
    });

    const leftPost = new THREE.Mesh(new THREE.BoxGeometry(0.65, 11, 0.65), postMat);
    leftPost.position.set(-9.5, 5.5, 0);
    const rightPost = leftPost.clone();
    rightPost.position.x = 9.5;

    const topBar = new THREE.Mesh(new THREE.BoxGeometry(19.6, 0.85, 0.65), postMat);
    topBar.position.set(0, 11, 0);

    const curtain = new THREE.Mesh(new THREE.PlaneGeometry(18.5, 1.7), bannerMat);
    curtain.position.set(0, 10.05, 0); // top banner only: road/cars stay visible

    this.gateMesh.add(leftPost, rightPost, topBar, curtain);

    const ringGeo = new THREE.RingGeometry(6.5, 8.2, 32);
    ringGeo.rotateX(-Math.PI / 2);
    this.beaconRing = new THREE.Mesh(
      ringGeo,
      new THREE.MeshBasicMaterial({
        color: 0x06b6d4,
        side: THREE.DoubleSide,
        transparent: true,
        opacity: 0.85,
      })
    );
    this.beaconRing.position.y = 0.25;
    this.gateMesh.add(this.beaconRing);

    this.group.add(this.gateMesh);
    this.group.visible = false;
    scene.add(this.group);
  }

  public start(waypoints: Waypoint[], laps: number, isLoop: boolean): void {
    this.waypoints = waypoints;
    this.totalLaps = Number.isFinite(laps) ? Math.max(1, Math.floor(laps)) : 1;
    this.isLoop = isLoop;
    this.currentLap = 1;
    this.currentIndex = waypoints.length > 1 ? 1 : 0;
    this.group.visible = true;
    this.positionGate();
  }

  public stop(): void {
    this.group.visible = false;
    this.waypoints = [];
  }

  public getCurrentTarget(): Waypoint | null {
    if (this.waypoints.length === 0) return null;
    return this.waypoints[this.currentIndex % this.waypoints.length];
  }

  public getTotalCheckpoints(): number {
    return this.waypoints.length;
  }

  private positionGate(): void {
    const wp = this.getCurrentTarget();
    if (!wp) return;
    const prevIdx = (this.currentIndex - 1 + this.waypoints.length) % this.waypoints.length;
    const prev = this.waypoints[prevIdx];
    const yaw = Math.atan2(wp.x - prev.x, wp.z - prev.z);
    const y = this.terrain.getHeightAt(wp.x, wp.z);
    this.gateMesh.position.set(wp.x, y, wp.z);
    this.gateMesh.rotation.y = yaw;
  }

  /**
   * Returns true if the player passed the ordered checkpoint, and whether race finished.
   */
  public checkPlayer(x: number, z: number): { passed: boolean; finished: boolean; distance: number } {
    const wp = this.getCurrentTarget();
    if (!wp) return { passed: false, finished: false, distance: 0 };
    const dist = Math.hypot(x - wp.x, z - wp.z);
    if (!Number.isFinite(dist)) return { passed: false, finished: false, distance: 0 };
    if (dist <= this.gateRadius) {
      if (this.isLoop) {
        // A lap only completes at waypoint 0 (start/finish). Passing the
        // last waypoint merely arms waypoint 0 as the next target; the
        // race must not finish / the lap must not roll over there.
        if (this.currentIndex === 0) {
          if (this.currentLap >= this.totalLaps) {
            this.group.visible = false;
            return { passed: true, finished: true, distance: 0 };
          }
          this.currentLap++;
          this.currentIndex = this.waypoints.length > 1 ? 1 : 0;
        } else {
          this.currentIndex = (this.currentIndex + 1) % this.waypoints.length;
        }
      } else {
        if (this.currentIndex >= this.waypoints.length - 1) {
          this.group.visible = false;
          return { passed: true, finished: true, distance: 0 };
        }
        this.currentIndex++;
      }
      this.positionGate();
      const next = this.getCurrentTarget();
      return { passed: true, finished: false, distance: next ? Math.hypot(x-next.x,z-next.z) : 0 };
    }
    return { passed: false, finished: false, distance: dist };
  }
}
