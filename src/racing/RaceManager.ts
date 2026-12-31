import * as THREE from 'three';
import { AIPersonality, RaceHUDState, RaceResultEntry, RaceResultSummary } from '../game/types';
import { normalizeAngle } from '../utils/MathUtils';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { VehiclePhysicsBody } from '../physics/VehiclePhysics';
import { VehicleMesh } from '../vehicles/Vehicle';
import { computeEffectiveSpec, createDefaultCustomization } from '../vehicles/VehicleConfig';
import { VEHICLE_REGISTRY } from '../vehicles/VehicleRegistry';
import { RacingAI } from '../ai/RacingAI';
import { TerrainSystem } from '../world/Terrain';
import { CheckpointSystem } from './CheckpointSystem';
import { RaceEventDef } from './RaceEvent';
import { buildRaceSummary } from './RaceResults';

interface OpponentRacer {
  ai: RacingAI;
  mesh: VehicleMesh;
  body: VehiclePhysicsBody;
  laneOffset: number;
  vehicleName: string;
}

const AI_NAMES = ['Sora Vance', 'Marco Bellini', 'Elena Novak', 'Jax Mercer'];
const AI_PERSONALITIES: AIPersonality[] = ['aggressive', 'technical', 'balanced', 'defensive'];
const AI_COLORS = ['#0ea5e9', '#10b981', '#a855f7', '#f43f5e'];

export class RaceManager {
  public active = false;
  public currentEvent: RaceEventDef | null = null;
  public countdownTimer = 0; // >0 counting 3..2..1, <=0 racing
  public elapsedMs = 0;
  public driftScore = 0;
  public currentDrift = 0;
  public wrongWay = false;
  public lastDistance = 0;
  public readonly checkpoints: CheckpointSystem;
  public readonly opponents: OpponentRacer[] = [];

  private readonly scene: THREE.Scene;
  private readonly terrain: TerrainSystem;
  private readonly contactShadowTex: THREE.CanvasTexture;

  constructor(scene: THREE.Scene, terrain: TerrainSystem, contactShadowTex: THREE.CanvasTexture) {
    this.scene = scene;
    this.terrain = terrain;
    this.contactShadowTex = contactShadowTex;
    this.checkpoints = new CheckpointSystem(scene, terrain);
  }

  public startRace(event: RaceEventDef, playerBody: VehiclePhysicsBody): void {
    this.cleanupOpponents();
    this.currentEvent = event;
    this.active = true;
    this.countdownTimer = 3.2;
    this.elapsedMs = 0;
    this.driftScore = 0;
    this.currentDrift = 0;
    this.wrongWay = false;

    const w0 = event.waypoints[0];
    const w1 = event.waypoints[1] || w0;
    const startYaw = Math.atan2(w1.x - w0.x, w1.z - w0.z);
    const rightX = Math.cos(startYaw);
    const rightZ = -Math.sin(startYaw);
    const fwdX = Math.sin(startYaw);
    const fwdZ = Math.cos(startYaw);

    // Position player on starting grid
    const playerRow = event.opponents > 0 ? 1 : 0;
    const px = w0.x - fwdX * (playerRow * 7.5) + rightX * (event.opponents > 0 ? 2.4 : 0);
    const pz = w0.z - fwdZ * (playerRow * 7.5) + rightZ * (event.opponents > 0 ? 2.4 : 0);
    playerBody.reset(px, this.terrain.getHeightAt(px, pz), pz, startYaw);

    const opponentRosterIds = [
      'kuroki-r34',
      'akuma-apex',
      'blitzkrieg-m4',
      'banshee-hellhound',
      'veloce-stradale',
      'diablo-countach',
      'rallye-quattro',
      'stallion-gt69',
    ];

    // Spawn AI opponents on staggered grid
    for (let i = 0; i < event.opponents; i++) {
      const targetId = opponentRosterIds[i % opponentRosterIds.length];
      const spec = VEHICLE_REGISTRY.find((v) => v.id === targetId) || VEHICLE_REGISTRY[i % VEHICLE_REGISTRY.length];
      const custom = createDefaultCustomization(AI_COLORS[i % AI_COLORS.length]);
      custom.spoilerStyle = i % 2 === 0 ? 2 : 1;
      const eff = computeEffectiveSpec(spec, custom.upgrades);

      const col = i % 2 === 0 ? -1 : 1;
      const row = Math.floor(i / 2);
      const ox = w0.x - fwdX * (row * 7.5) + rightX * (col * 2.5);
      const oz = w0.z - fwdZ * (row * 7.5) + rightZ * (col * 2.5);
      const oy = this.terrain.getHeightAt(ox, oz);

      const mesh = new VehicleMesh(spec, custom, this.contactShadowTex, {
        isPlayer: false,
        castShadow: false,
      });
      mesh.root.position.set(ox, oy, oz);
      mesh.root.rotation.y = startYaw;
      this.scene.add(mesh.root);

      const body = new VehiclePhysicsBody(eff, ox, oy, oz, startYaw);
      const ai = new RacingAI(AI_NAMES[i % AI_NAMES.length], AI_PERSONALITIES[i % AI_PERSONALITIES.length]);
      ai.reset(event.waypoints.length > 1 ? 1 : 0);

      this.opponents.push({
        ai,
        mesh,
        body,
        laneOffset: (i - 1) * 2.6,
        vehicleName: spec.name,
      });
    }

    const isLoop = event.type === 'circuit' || event.type === 'drift' || event.type === 'timeTrial';
    this.checkpoints.start(event.waypoints, event.laps, isLoop);
  }

  public abortRace(): void {
    this.active = false;
    this.currentEvent = null;
    this.checkpoints.stop();
    this.cleanupOpponents();
  }

  private cleanupOpponents(): void {
    for (const o of this.opponents) {
      this.scene.remove(o.mesh.root);
      o.mesh.dispose();
    }
    this.opponents.length = 0;
  }

  public isCountdownBlocking(): boolean {
    return this.active && this.countdownTimer > 0.25;
  }

  public update(
    dt: number,
    playerBody: VehiclePhysicsBody,
    playerVehicleName: string,
    physics: PhysicsWorld,
    nightFactor: number,
    weatherGripMul: number,
    previousBestTimeMs?: number
  ): {
    finishedSummary: RaceResultSummary | null;
    checkpointPassed: boolean;
    maxImpact: number;
    hitBody: VehiclePhysicsBody | null;
  } {
    if (!this.active || !this.currentEvent) {
      return { finishedSummary: null, checkpointPassed: false, maxImpact: 0, hitBody: null };
    }

    const event = this.currentEvent;
    let maxImpact = 0;
    let hitBody: VehiclePhysicsBody | null = null;
    let checkpointPassed = false;

    if (this.countdownTimer > -0.6) {
      this.countdownTimer -= dt;
    }

    const isRacing = this.countdownTimer <= 0.25;
    if (isRacing) {
      this.elapsedMs += dt * 1000;
    }

    // Track drift points during races (big bonus in drift events)
    if (isRacing && playerBody.isDrifting) {
      this.currentDrift += playerBody.driftAngleDeg * playerBody.speedKmh * dt * 0.12;
    } else if (this.currentDrift > 0) {
      this.driftScore += this.currentDrift;
      this.currentDrift = 0;
    }

    // Update AI opponents with gentle wheel-to-wheel competitive pacing
    const isLoop = event.type === 'circuit' || event.type === 'drift' || event.type === 'timeTrial';
    const playerRemMeters = isRacing
      ? this.computeRemainingDistanceMeters(
          playerBody.x,
          playerBody.z,
          this.checkpoints.currentIndex,
          this.checkpoints.currentLap
        )
      : 0;
    for (const op of this.opponents) {
      if (isRacing) {
        const opRemMeters = this.computeRemainingDistanceMeters(
          op.body.x,
          op.body.z,
          op.ai.waypointIndex,
          op.ai.lap
        );
        // Positive delta = AI is further from finish (behind player) -> mild catch-up; negative -> mild ease
        const gapMeters = opRemMeters - playerRemMeters;
        const paceMul = 1.0 + Math.max(-0.07, Math.min(0.085, gapMeters * 0.00045));
        const aiInput = op.ai.computeInput(
          op.body,
          event.waypoints,
          isLoop,
          event.laps,
          this.elapsedMs,
          dt,
          op.laneOffset,
          paceMul
        );
        physics.stepVehicle(op.body, dt, aiInput, 'arcade', weatherGripMul, false, op.ai.finished);
        const impact = physics.resolveVehiclePair(playerBody, op.body);
        if (impact > maxImpact) {
          maxImpact = impact;
          hitBody = op.body;
        }
      }

      op.mesh.root.position.set(op.body.x, op.body.y, op.body.z);
      op.mesh.root.rotation.set(op.body.groundPitchRad, op.body.yaw, op.body.groundRollRad, 'YXZ');
      op.mesh.updateVisuals(
        dt,
        op.body.steerAngle,
        op.body.wheelSpinRad,
        op.ai.finished || op.body.brakeApplied > 0.25,
        nightFactor,
        op.body.pitchRad,
        op.body.rollRad,
        op.body.suspCompressions
      );
    }

    // Resolve opponent-vs-opponent collisions so AI cars never ghost through each other
    if (isRacing && this.opponents.length > 1) {
      for (let i = 0; i < this.opponents.length; i++) {
        for (let j = i + 1; j < this.opponents.length; j++) {
          physics.resolveVehiclePair(this.opponents[i].body, this.opponents[j].body);
        }
      }
    }

    // Wrong way detection & checkpoint check
    const target = this.checkpoints.getCurrentTarget();
    if (target) {
      const toWpYaw = Math.atan2(target.x - playerBody.x, target.z - playerBody.z);
      this.wrongWay = isRacing && playerBody.speedKmh > 18 && Math.abs(normalizeAngle(toWpYaw - playerBody.yaw)) > 2.2;
    }

    if (isRacing) {
      const cp = this.checkpoints.checkPlayer(playerBody.x, playerBody.z);
      checkpointPassed = cp.passed;
      this.lastDistance = cp.distance;

      if (cp.finished) {
        if (this.currentDrift > 0) {
          this.driftScore += this.currentDrift;
          this.currentDrift = 0;
        }
        const standings = this.computeStandings(playerBody, playerVehicleName, true);
        const summary = buildRaceSummary(
          event,
          standings,
          this.elapsedMs,
          this.driftScore,
          previousBestTimeMs
        );
        this.abortRace();
        return { finishedSummary: summary, checkpointPassed: true, maxImpact, hitBody };
      }
    }

    return { finishedSummary: null, checkpointPassed, maxImpact, hitBody };
  }

  private computeRemainingDistanceMeters(
    bodyX: number,
    bodyZ: number,
    currentWp: number,
    currentLap: number
  ): number {
    if (!this.currentEvent) return 0;
    const wps = this.currentEvent.waypoints;
    if (wps.length === 0) return 0;
    const isLoop =
      this.currentEvent.type === 'circuit' ||
      this.currentEvent.type === 'drift' ||
      this.currentEvent.type === 'timeTrial';

    const idx = Math.max(0, Math.min(wps.length - 1, currentWp % wps.length));
    let dist = Math.hypot(wps[idx].x - bodyX, wps[idx].z - bodyZ);

    if (isLoop) {
      for (let i = idx; i < wps.length; i++) {
        const a = wps[i];
        const b = wps[(i + 1) % wps.length];
        dist += Math.hypot(b.x - a.x, b.z - a.z);
      }
      const remainingFullLaps = Math.max(0, this.currentEvent.laps - currentLap);
      if (remainingFullLaps > 0) {
        let lapLen = 0;
        for (let i = 0; i < wps.length; i++) {
          const a = wps[i];
          const b = wps[(i + 1) % wps.length];
          lapLen += Math.hypot(b.x - a.x, b.z - a.z);
        }
        dist += lapLen * remainingFullLaps;
      }
    } else {
      for (let i = idx; i < wps.length - 1; i++) {
        const a = wps[i];
        const b = wps[i + 1];
        dist += Math.hypot(b.x - a.x, b.z - a.z);
      }
    }
    return dist;
  }

  private computeStandings(
    playerBody: VehiclePhysicsBody,
    playerVehicleName: string,
    playerFinished: boolean
  ): RaceResultEntry[] {
    if (!this.currentEvent) return [];
    const wps = this.currentEvent.waypoints;
    const wp = this.checkpoints.getCurrentTarget();
    const playerDist = wp ? Math.hypot(wp.x - playerBody.x, wp.z - playerBody.z) : 0;

    // Separate ranking metric (finished racers always rank above unfinished, sorted by finish time)
    const entries: Array<RaceResultEntry & { finished: boolean; progressScore: number }> = [
      {
        name: 'You',
        vehicleName: playerVehicleName,
        timeMs: this.elapsedMs,
        position: 1,
        isPlayer: true,
        finished: playerFinished,
        progressScore: this.checkpoints.currentLap * 100000 + this.checkpoints.currentIndex * 1000 - playerDist,
      },
    ];

    for (const op of this.opponents) {
      let estTime = op.ai.finishTimeMs;
      if (!op.ai.finished) {
        const remMeters = this.computeRemainingDistanceMeters(
          op.body.x,
          op.body.z,
          op.ai.waypointIndex,
          op.ai.lap
        );
        const avgRaceSpeedMps = Math.max(26, Math.min(58, (Math.abs(op.body.forwardSpeed) + 38) * 0.5));
        const etaMs = (remMeters / avgRaceSpeedMps) * 1000;
        // Clamp ETA to a sane realistic window so results never show absurd multi-hour times
        estTime = this.elapsedMs + Math.max(600, Math.min(180000, etaMs));
      }
      const opWp = wps[op.ai.waypointIndex % Math.max(1, wps.length)];
      const opDist = opWp ? Math.hypot(opWp.x - op.body.x, opWp.z - op.body.z) : 0;
      entries.push({
        name: op.ai.name,
        vehicleName: op.vehicleName,
        timeMs: estTime,
        position: 1,
        isPlayer: false,
        personality: op.ai.personality,
        finished: op.ai.finished,
        progressScore: op.ai.lap * 100000 + op.ai.waypointIndex * 1000 - opDist,
      });
    }

    entries.sort((a, b) => {
      if (a.finished && b.finished) return a.timeMs - b.timeMs;
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return b.progressScore - a.progressScore;
    });

    return entries.map((e, i) => ({
      name: e.name,
      vehicleName: e.vehicleName,
      timeMs: e.timeMs,
      position: i + 1,
      isPlayer: e.isPlayer,
      personality: e.personality,
    }));
  }

  public getHUDState(playerBody: VehiclePhysicsBody, playerVehicleName: string): RaceHUDState {
    if (!this.active || !this.currentEvent) {
      return {
        active: false,
        eventId: '',
        eventName: '',
        raceType: 'sprint',
        countdown: -1,
        position: 1,
        totalRacers: 1,
        lap: 1,
        totalLaps: 1,
        checkpointIndex: 0,
        totalCheckpoints: 0,
        elapsedMs: 0,
        driftScore: 0,
        currentDrift: 0,
        nextCheckpointDist: 0,
        wrongWay: false,
      };
    }

    const standings = this.computeStandings(playerBody, playerVehicleName, false);
    const pPos = standings.find((s) => s.isPlayer)?.position || 1;
    const countdownVal =
      this.countdownTimer > 2.2
        ? 3
        : this.countdownTimer > 1.2
        ? 2
        : this.countdownTimer > 0.25
        ? 1
        : this.countdownTimer > -0.5
        ? 0
        : -1;

    return {
      active: true,
      eventId: this.currentEvent.id,
      eventName: this.currentEvent.name,
      raceType: this.currentEvent.type,
      countdown: countdownVal,
      position: pPos,
      totalRacers: this.opponents.length + 1,
      lap: this.checkpoints.currentLap,
      totalLaps: this.currentEvent.laps,
      checkpointIndex: this.checkpoints.currentIndex,
      totalCheckpoints: this.checkpoints.getTotalCheckpoints(),
      elapsedMs: this.elapsedMs,
      driftScore: Math.round(this.driftScore),
      currentDrift: Math.round(this.currentDrift),
      nextCheckpointDist: Math.round(this.lastDistance),
      wrongWay: this.wrongWay,
    };
  }

  public dispose(): void {
    this.cleanupOpponents();
  }
}
