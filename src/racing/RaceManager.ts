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
    this.lastDistance = event.waypoints[1] ? Math.hypot(event.waypoints[1].x-event.waypoints[0].x, event.waypoints[1].z-event.waypoints[0].z) : 0;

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
    dt = Number.isFinite(dt) ? Math.max(0, Math.min(0.1, dt)) : 0;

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
        let aiInput = op.ai.computeInput(
          op.body,
          event.waypoints,
          isLoop,
          event.laps,
          this.elapsedMs,
          dt,
          op.laneOffset,
          paceMul,
          [
            { x: playerBody.x, z: playerBody.z, speedKmh: playerBody.speedKmh },
            ...this.opponents.filter((o) => o !== op).map((o) => ({ x: o.body.x, z: o.body.z, speedKmh: o.body.speedKmh })),
          ]
        );
        if (op.ai.consumeRespawnRequest()) {
          this.respawnOpponent(op, isLoop);
          aiInput = op.ai.computeInput(
            op.body,
            event.waypoints,
            isLoop,
            event.laps,
            this.elapsedMs,
            dt,
            op.laneOffset,
            paceMul
          );
          op.ai.consumeRespawnRequest();
        }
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
      if (!isRacing) this.lastDistance = Math.hypot(playerBody.x-target.x, playerBody.z-target.z);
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

  /**
   * Put a stuck opponent back on route at the waypoint behind its current
   * target (never ahead of where it had got to), facing the target.
   */
  private respawnOpponent(op: OpponentRacer, isLoop: boolean): void {
    if (!this.currentEvent) return;
    const wps = this.currentEvent.waypoints;
    if (wps.length === 0) return;
    const targetIdx =
      ((Math.floor(op.ai.waypointIndex) % wps.length) + wps.length) % wps.length;
    const prevIdx = isLoop
      ? (targetIdx - 1 + wps.length) % wps.length
      : Math.max(0, targetIdx - 1);
    const prev = wps[prevIdx];
    const target = wps[targetIdx];
    const segX = target.x - prev.x;
    const segZ = target.z - prev.z;
    const segLen = Math.hypot(segX, segZ);
    const yaw = segLen > 0.01 ? Math.atan2(segX, segZ) : op.body.yaw;
    // Nudge a little along the segment and keep a (halved) lane offset so
    // respawned cars do not stack exactly on the waypoint / each other.
    const along = Math.min(12, segLen * 0.25);
    const fwdX = segLen > 0.01 ? segX / segLen : Math.sin(yaw);
    const fwdZ = segLen > 0.01 ? segZ / segLen : Math.cos(yaw);
    const rightX = Math.cos(yaw);
    const rightZ = -Math.sin(yaw);
    const lane = op.laneOffset * 0.5;
    const x = prev.x + fwdX * along + rightX * lane;
    const z = prev.z + fwdZ * along + rightZ * lane;
    op.body.reset(x, this.terrain.getHeightAt(x, z), z, yaw);
    op.ai.onRespawned();
  }

  private computeRemainingDistanceMeters(
    bodyX: number,
    bodyZ: number,
    currentWp: number,
    currentLap: number
  ): number {
    if (!this.currentEvent) return 0;
    const wps = this.currentEvent.waypoints;
    if (wps.length === 0 || !Number.isFinite(bodyX) || !Number.isFinite(bodyZ)) return 0;
    const isLoop =
      this.currentEvent.type === 'circuit' ||
      this.currentEvent.type === 'drift' ||
      this.currentEvent.type === 'timeTrial';

    const idx = Number.isFinite(currentWp)
      ? ((Math.floor(currentWp) % wps.length) + wps.length) % wps.length
      : 0;
    // Route still to drive: body -> target waypoint -> ... -> finish.
    // On a loop the finish of the current lap is waypoint 0, so the
    // segment chain runs idx -> idx+1 -> ... -> 0 and stops there. When
    // the target already IS waypoint 0 there is no chain left this lap;
    // adding idx..end segments here used to over-count a whole lap.
    let dist = Math.hypot(wps[idx].x - bodyX, wps[idx].z - bodyZ);
    if (isLoop) {
      for (let i = idx; i !== 0 && i < wps.length; i++) {
        const a = wps[i];
        const b = wps[(i + 1) % wps.length];
        dist += Math.hypot(b.x - a.x, b.z - a.z);
      }
      const laps = Number.isFinite(this.currentEvent.laps)
        ? Math.max(1, Math.floor(this.currentEvent.laps))
        : 1;
      const lap = Number.isFinite(currentLap) ? Math.floor(currentLap) : 1;
      const remainingFullLaps = Math.max(0, laps - lap);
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
    return Number.isFinite(dist) ? dist : 0;
  }

  private computeStandings(
    playerBody: VehiclePhysicsBody,
    playerVehicleName: string,
    playerFinished: boolean
  ): RaceResultEntry[] {
    if (!this.currentEvent) return [];

    // Rank unfinished racers by actual remaining route distance (smaller
    // is ahead). The old lap*100000 + index*1000 - distToNextWaypoint
    // score broke whenever a segment was longer than 1000 m, a racer was
    // >1000 m from its target, or its target wrapped to waypoint 0.
    const entries: Array<RaceResultEntry & { finished: boolean; remainingMeters: number }> = [
      {
        name: 'You',
        vehicleName: playerVehicleName,
        timeMs: this.elapsedMs,
        position: 1,
        isPlayer: true,
        finished: playerFinished,
        remainingMeters: playerFinished
          ? 0
          : this.computeRemainingDistanceMeters(
              playerBody.x,
              playerBody.z,
              this.checkpoints.currentIndex,
              this.checkpoints.currentLap
            ),
      },
    ];

    for (const op of this.opponents) {
      const remMeters = op.ai.finished
        ? 0
        : this.computeRemainingDistanceMeters(
            op.body.x,
            op.body.z,
            op.ai.waypointIndex,
            op.ai.lap
          );
      let estTime = op.ai.finishTimeMs;
      if (!op.ai.finished) {
        const avgRaceSpeedMps = Math.max(26, Math.min(58, (Math.abs(op.body.forwardSpeed) + 38) * 0.5));
        const etaMs = (remMeters / avgRaceSpeedMps) * 1000;
        // Clamp ETA to a sane realistic window so results never show absurd multi-hour times
        estTime = this.elapsedMs + Math.max(600, Math.min(180000, etaMs));
      }
      entries.push({
        name: op.ai.name,
        vehicleName: op.vehicleName,
        timeMs: estTime,
        position: 1,
        isPlayer: false,
        personality: op.ai.personality,
        finished: op.ai.finished,
        remainingMeters: remMeters,
      });
    }

    entries.sort((a, b) => {
      if (a.finished && b.finished) return a.timeMs - b.timeMs;
      if (a.finished !== b.finished) return a.finished ? -1 : 1;
      return a.remainingMeters - b.remainingMeters;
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
