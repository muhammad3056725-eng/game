import * as THREE from 'three';
import { PursuitHUDState } from '../game/types';
import { clamp, normalizeAngle } from '../utils/MathUtils';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { VehiclePhysicsBody } from '../physics/VehiclePhysics';
import { VehicleMesh } from '../vehicles/Vehicle';
import { computeEffectiveSpec, createDefaultCustomization } from '../vehicles/VehicleConfig';
import { POLICE_SPEC } from '../vehicles/VehicleRegistry';
import { emptyVehicleInput } from '../vehicles/VehicleController';
import { TerrainSystem } from '../world/Terrain';

interface PoliceUnit {
  mesh: VehicleMesh;
  body: VehiclePhysicsBody;
  active: boolean;
  stuckTimer: number;
  reverseTimer: number;
  recoveryAttempts: number;
}

export class PoliceSystem {
  public heatLevel = 0; // 0..4
  public active = false;
  public evading = false;
  public evadeTimer = 0;
  private heatScore = 0;
  private lastUnitsInRange = 0;
  private readonly units: PoliceUnit[] = [];
  private readonly scene: THREE.Scene;
  private readonly terrain: TerrainSystem;
  private readonly maxUnits = 3;

  constructor(scene: THREE.Scene, terrain: TerrainSystem, contactShadowTex: THREE.CanvasTexture) {
    this.scene = scene;
    this.terrain = terrain;

    for (let i = 0; i < this.maxUnits; i++) {
      const custom = createDefaultCustomization(POLICE_SPEC.defaultColor);
      custom.paintFinish = 'gloss';
      const eff = computeEffectiveSpec(POLICE_SPEC, custom.upgrades);
      const mesh = new VehicleMesh(POLICE_SPEC, custom, contactShadowTex, {
        isPlayer: false,
        castShadow: false,
      });
      mesh.root.visible = false;
      scene.add(mesh.root);
      const body = new VehiclePhysicsBody(eff, 0, -50, 0, 0);
      this.units.push({ mesh, body, active: false, stuckTimer: 0, reverseTimer: 0, recoveryAttempts: 0 });
    }
  }

  public triggerPursuitBoost(amount: number): void {
    if (!Number.isFinite(amount)) return;
    this.heatScore = Math.max(0, Math.min(100, this.heatScore + amount));
    this.recalcHeat();
  }

  public clearPursuit(): void {
    this.active = false;
    this.heatLevel = 0;
    this.heatScore = 0;
    this.evading = false;
    this.evadeTimer = 0;
    this.lastUnitsInRange = 0;
    for (const u of this.units) {
      u.active = false;
      u.stuckTimer = 0;
      u.reverseTimer = 0;
      u.recoveryAttempts = 0;
      u.mesh.root.visible = false;
    }
  }

  private recalcHeat(): void {
    const prev = this.heatLevel;
    if (this.heatScore >= 82) this.heatLevel = 4;
    else if (this.heatScore >= 58) this.heatLevel = 3;
    else if (this.heatScore >= 34) this.heatLevel = 2;
    else if (this.heatScore >= 16) this.heatLevel = 1;
    else this.heatLevel = 0;
    this.active = this.heatLevel > 0;
    if (this.active && this.heatLevel > prev) {
      this.evading = false;
      this.evadeTimer = 0;
    }
  }

  public update(
    dt: number,
    playerBody: VehiclePhysicsBody,
    physics: PhysicsWorld,
    nightFactor: number,
    inRace: boolean,
    enabled: boolean
  ): { hud: PursuitHUDState; maxImpact: number; hitBody: VehiclePhysicsBody | null } {
    if (!enabled) {
      if (this.active) this.clearPursuit();
      return { hud: this.getHUDState(0), maxImpact: 0, hitBody: null };
    }

    dt = Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0;
    if (!Number.isFinite(this.heatScore)) this.heatScore = 0;

    // Detect speeding or active street racing; otherwise heat decays.
    // The old active-and-slow branch was an empty comment, so once a
    // pursuit started the heat score was frozen forever (units in range
    // also blocked the evade timer) unless the player outran everyone.
    if (inRace) {
      this.heatScore = Math.min(100, this.heatScore + dt * 2.2);
    } else if (playerBody.speedKmh > 158) {
      this.heatScore = Math.min(100, this.heatScore + dt * 3.8);
    } else if (this.active) {
      // Calm driving cools heat: fast once units have lost the player,
      // slow while they are still alongside, slowest just under the
      // speeding threshold.
      const base = playerBody.speedKmh < 60 ? 2.4 : playerBody.speedKmh < 120 ? 1.4 : 0.5;
      const rate = this.lastUnitsInRange > 0 ? base * 0.35 : base;
      this.heatScore = Math.max(0, this.heatScore - dt * rate);
    } else {
      this.heatScore = Math.max(0, this.heatScore - dt * 2.0);
    }
    this.recalcHeat();

    const desiredUnits = this.active ? Math.min(this.maxUnits, Math.max(1, this.heatLevel - (this.heatLevel > 1 ? 1 : 0))) : 0;
    let unitsInRange = 0;
    let maxImpact = 0;
    let hitBody: VehiclePhysicsBody | null = null;

    for (let i = 0; i < this.units.length; i++) {
      const u = this.units[i];
      if (i < desiredUnits) {
        if (!u.active) {
          // Spawn behind player along road direction
          const angle = playerBody.yaw + Math.PI + (i - 1) * 0.45;
          const dist = 52 + i * 16;
          const sx = playerBody.x + Math.sin(angle) * dist;
          const sz = playerBody.z + Math.cos(angle) * dist;
          const sy = this.terrain.getHeightAt(sx, sz);
          u.body.reset(sx, sy, sz, playerBody.yaw);
          u.stuckTimer = 0;
          u.reverseTimer = 0;
          u.recoveryAttempts = 0;
          u.active = true;
          u.mesh.root.visible = true;
        }

        // Steering toward player with interception lead
        const dx = playerBody.x + playerBody.vx * 0.4 - u.body.x;
        const dz = playerBody.z + playerBody.vz * 0.4 - u.body.z;
        const dist = Math.hypot(dx, dz);
        if (dist < 85) unitsInRange++;

        const desiredYaw = Math.atan2(dx, dz);
        const diff = normalizeAngle(desiredYaw - u.body.yaw);

        // Stuck recovery: a unit wedged on scenery used to throttle
        // against it forever (and, being 'in range', froze evasion).
        // Reverse out once; if it wedges again, reposition behind the
        // player like the far-away respawn below.
        if (!Number.isFinite(u.body.x) || !Number.isFinite(u.body.z)) {
          u.recoveryAttempts = 2;
          u.stuckTimer = 99;
        } else if (u.body.speedKmh < 4 && dist > 14) {
          u.stuckTimer += dt;
        } else {
          u.stuckTimer = 0;
          // Reaching the player proves recovery worked; merely getting
          // back up to speed on the way into the same wall does not.
          if (dist <= 14) u.recoveryAttempts = 0;
        }
        if (u.stuckTimer > 2.0 && u.reverseTimer <= 0) {
          u.stuckTimer = 0;
          if (u.recoveryAttempts >= 1) {
            const ang = playerBody.yaw + Math.PI + (i - 1) * 0.45;
            const sx = playerBody.x + Math.sin(ang) * (52 + i * 16);
            const sz = playerBody.z + Math.cos(ang) * (52 + i * 16);
            u.body.reset(sx, this.terrain.getHeightAt(sx, sz), sz, playerBody.yaw);
            u.recoveryAttempts = 0;
          } else {
            u.recoveryAttempts++;
            u.reverseTimer = 1.0;
          }
        }

        const input = emptyVehicleInput();
        if (u.reverseTimer > 0) {
          u.reverseTimer -= dt;
          input.brake = 0.85;
          input.steer = -0.55;
        } else {
          input.steer = clamp(diff * 2.0, -1, 1);
          input.throttle = dist > 12 ? clamp(0.75 + this.heatLevel * 0.08, 0.7, 1.0) : 0.45;
          if (Math.abs(diff) > 0.7 && u.body.speedKmh > 60) {
            input.brake = 0.45;
          }
        }

        physics.stepVehicle(u.body, dt, input, 'arcade', 1.05, false);
        const impact = physics.resolveVehiclePair(playerBody, u.body);
        if (impact > maxImpact) {
          maxImpact = impact;
          hitBody = u.body;
        }

        // If extremely far away during active chase, reposition cleanly behind sightline
        if (dist > 220) {
          const ang = playerBody.yaw + Math.PI;
          const sx = playerBody.x + Math.sin(ang) * 95;
          const sz = playerBody.z + Math.cos(ang) * 95;
          u.body.reset(sx, this.terrain.getHeightAt(sx, sz), sz, playerBody.yaw);
        }

        u.mesh.root.position.set(u.body.x, u.body.y, u.body.z);
        u.mesh.root.rotation.set(u.body.groundPitchRad, u.body.yaw, u.body.groundRollRad, 'YXZ');
        u.mesh.updateVisuals(
          dt,
          u.body.steerAngle,
          u.body.wheelSpinRad,
          u.body.brakeApplied > 0.2,
          nightFactor,
          u.body.pitchRad,
          u.body.rollRad,
          u.body.suspCompressions,
          true
        );
      } else if (u.active) {
        u.active = false;
        u.mesh.root.visible = false;
      }
    }

    // Resolve police-vs-police collisions
    for (let i = 0; i < this.units.length; i++) {
      if (!this.units[i].active) continue;
      for (let j = i + 1; j < this.units.length; j++) {
        if (!this.units[j].active) continue;
        physics.resolveVehiclePair(this.units[i].body, this.units[j].body);
      }
    }

    // Evasion cooldown
    if (this.active) {
      if (unitsInRange === 0) {
        this.evading = true;
        this.evadeTimer += dt;
        if (this.evadeTimer >= 8) {
          this.clearPursuit();
        }
      } else {
        this.evading = false;
        this.evadeTimer = Math.max(0, this.evadeTimer - dt * 1.5);
      }
    }

    this.lastUnitsInRange = unitsInRange;
    return { hud: this.getHUDState(unitsInRange), maxImpact, hitBody };
  }

  public getActiveBodies(): VehiclePhysicsBody[] {
    const out: VehiclePhysicsBody[] = [];
    for (const u of this.units) {
      if (u.active) out.push(u.body);
    }
    return out;
  }

  public getActivePositions(): Array<{ x: number; z: number; yaw: number }> {
    return this.units
      .filter((u) => u.active)
      .map((u) => ({ x: u.body.x, z: u.body.z, yaw: u.body.yaw }));
  }

  private getHUDState(unitsInRange: number): PursuitHUDState {
    return {
      active: this.active,
      heatLevel: this.heatLevel,
      evading: this.evading,
      evadeProgress: clamp(this.evadeTimer / 8, 0, 1),
      unitsInRange,
    };
  }

  public dispose(): void {
    for (const u of this.units) {
      this.scene.remove(u.mesh.root);
      u.mesh.dispose();
    }
  }
}
