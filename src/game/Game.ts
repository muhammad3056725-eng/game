import * as THREE from 'three';
import { AudioManager } from '../audio/AudioManager';
import { PoliceSystem } from '../ai/PoliceAI';
import { TrafficManager } from '../ai/TrafficManager';
import { CameraManager } from '../camera/CameraManager';
import { InputManager } from '../input/InputManager';
import { CollisionSystem } from '../physics/CollisionSystem';
import { PhysicsWorld } from '../physics/PhysicsWorld';
import { VehiclePhysicsBody } from '../physics/VehiclePhysics';
import { COSMETIC_PRICES, getUpgradeCost, xpToLevel } from '../progression/Economy';
import { SaveManager } from '../progression/SaveManager';
import { EnvironmentSky } from '../rendering/Environment';
import { LightingRig } from '../rendering/Lighting';
import { ParticleSystem } from '../rendering/Particles';
import { ApexRenderer } from '../rendering/Renderer';
import { getRaceEvent, RACE_EVENTS } from '../racing/RaceEvent';
import { RaceManager } from '../racing/RaceManager';
import { lerp, lerpAngle } from '../utils/MathUtils';
import { PerformanceMonitor } from '../utils/PerformanceMonitor';
import { createProceduralTextures, ProceduralTexturePack } from '../utils/ProceduralTextures';
import { VehicleMesh } from '../vehicles/Vehicle';
import { computeEffectiveSpec } from '../vehicles/VehicleConfig';
import { emptyVehicleInput } from '../vehicles/VehicleController';
import { getVehicleDefaultCustom, getVehicleSpec, VEHICLE_REGISTRY } from '../vehicles/VehicleRegistry';
import { DayNightCycle } from '../world/DayNightCycle';
import { WeatherSystem } from '../world/Weather';
import { WorldManager } from '../world/WorldManager';
import { QUALITY_PROFILES, REGION_INFO } from './GameConfig';
import { GameLoop } from './GameLoop';
import { useApexStore } from './store';
import {
  CameraMode,
  GameSettings,
  MinimapEntity,
  NearbyPrompt,
  PlayerProfile,
  ScreenMode,
  UpgradeLevels,
  VehicleCustomization,
} from './types';

const GARAGE_STAGE_POS = new THREE.Vector3(0, 120, 0);

export class ProjectApexGame {
  public readonly input = new InputManager();
  private readonly saveManager = new SaveManager();
  private readonly perf = new PerformanceMonitor();
  private readonly collisions = new CollisionSystem();
  private readonly scene = new THREE.Scene();

  private apexRenderer: ApexRenderer;
  private textures: ProceduralTexturePack;
  private lighting: LightingRig;
  private sky: EnvironmentSky;
  private particles: ParticleSystem;
  private world: WorldManager;
  private physics: PhysicsWorld;
  private weather: WeatherSystem;
  private dayNight: DayNightCycle;
  private cameraMgr: CameraManager;
  private traffic: TrafficManager;
  private police: PoliceSystem;
  private races: RaceManager;
  private audio: AudioManager;
  private loop: GameLoop;

  private playerMesh!: VehicleMesh;
  private playerBody!: VehiclePhysicsBody;
  private garageMesh: VehicleMesh | null = null;
  private garageStageGroup = new THREE.Group();
  private garageShowcaseId = 'apex-gt4';

  private profile!: PlayerProfile;
  private hudTimer = 0;
  private lastCountdownVal = -1;
  private smokeTimer = 0;
  private saveDebounceTimer: number | null = null;
  private disposed = false;
  private initialized = false;
  private currentScreen: ScreenMode = 'loading';
  private _followPos = new THREE.Vector3();

  constructor(container: HTMLElement) {
    useApexStore.getState().setLoading(12, 'Initializing renderer');

    this.apexRenderer = new ApexRenderer(container, 'medium', {
      onContextLost: () => {
        useApexStore.getState().setWebglError('Graphics context was lost. Restoring...');
      },
      onContextRestored: () => {
        useApexStore.getState().setWebglError(null);
      },
    });
    this.apexRenderer.applyEnvironment(this.scene);

    useApexStore.getState().setLoading(30, 'Synthesizing procedural materials');
    this.textures = createProceduralTextures(this.apexRenderer.getMaxAnisotropy());

    this.lighting = new LightingRig(this.scene, 'medium', this.apexRenderer.isSoftwareGl);
    this.sky = new EnvironmentSky(this.scene);

    const q = QUALITY_PROFILES.medium;
    this.particles = new ParticleSystem(this.scene, this.textures.smokeSprite, q.smokePoolSize, q.rainCount);

    useApexStore.getState().setLoading(54, 'Constructing Apex City world');
    this.world = new WorldManager(this.scene, this.textures, this.collisions, 'medium', RACE_EVENTS);
    this.physics = new PhysicsWorld(this.collisions, this.world.roads, this.world.terrain);
    this.weather = new WeatherSystem('clear');
    this.dayNight = new DayNightCycle('goldenHour', false);

    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.cameraMgr = new CameraManager(aspect);

    useApexStore.getState().setLoading(74, 'Spawning traffic and race systems');
    this.traffic = new TrafficManager(
      this.scene,
      this.world.roads,
      this.world.terrain,
      this.textures.contactShadow,
      'medium'
    );
    this.police = new PoliceSystem(this.scene, this.world.terrain, this.textures.contactShadow);
    this.races = new RaceManager(this.scene, this.world.terrain, this.textures.contactShadow);
    this.audio = new AudioManager({
      master: 0.75,
      engine: 0.85,
      effects: 0.8,
      music: 0.5,
      environment: 0.65,
    });

    this.buildGarageStage();
    this.bindInputCallbacks();
    window.addEventListener('resize', this.handleResize);

    // Subscribe to screen changes from React UI
    this.loop = new GameLoop(
      {
        onFixedStep: this.fixedStep,
        onRender: this.renderFrame,
      },
      this.apexRenderer.isSoftwareGl,
      () => this.apexRenderer.renderer.getContext()
    );

    void this.bootAsync();
  }

  private async bootAsync(): Promise<void> {
    useApexStore.getState().setLoading(86, 'Loading player save');
    this.profile = await this.saveManager.loadProfile();
    if (this.disposed) return;

    this.applyAllSettings(this.profile.settings);
    this.spawnPlayerVehicle(this.profile.activeVehicleId, 0, 18, 0);
    this.rebuildGarageVehicle(this.profile.activeVehicleId);
    this.garageShowcaseId = this.profile.activeVehicleId;

    useApexStore.getState().setProfile(this.profile);
    useApexStore.getState().setLoading(100, 'Ready');
    useApexStore.getState().setScreen('menu');
    this.currentScreen = 'menu';
    this.initialized = true;

    this.loop.start();
  }

  private buildGarageStage(): void {
    this.garageStageGroup.position.copy(GARAGE_STAGE_POS);

    // Showroom polished floor
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(16, 16, 0.3, 48),
      new THREE.MeshStandardMaterial({
        map: this.textures.garageFloorMap,
        roughness: 0.24,
        metalness: 0.35,
      })
    );
    floor.position.y = -0.15;
    floor.receiveShadow = true;
    this.garageStageGroup.add(floor);

    // Rotating turntable rim accent
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(4.0, 4.18, 48),
      new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide })
    );
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.02;
    this.garageStageGroup.add(rim);

    // Architectural backdrop ring
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(15.5, 15.5, 8.5, 32, 1, true),
      new THREE.MeshStandardMaterial({
        color: 0x11151d,
        roughness: 0.85,
        metalness: 0.2,
        side: THREE.BackSide,
      })
    );
    wall.position.y = 4.2;
    this.garageStageGroup.add(wall);

    // Overhead LED strip bars
    for (let i = -2; i <= 2; i++) {
      const strip = new THREE.Mesh(
        new THREE.BoxGeometry(0.18, 0.08, 12),
        new THREE.MeshBasicMaterial({ color: 0xf1f5f9 })
      );
      strip.position.set(i * 2.2, 6.2, 0);
      this.garageStageGroup.add(strip);
    }

    // Studio key & rim point lights
    const key = new THREE.PointLight(0xfff4e0, 85, 35, 1.4);
    key.position.set(6, 5.5, 6);
    const cool = new THREE.PointLight(0x9bc7ff, 55, 35, 1.4);
    cool.position.set(-6, 4.8, -5);
    this.garageStageGroup.add(key, cool);

    this.garageStageGroup.visible = false;
    this.scene.add(this.garageStageGroup);
  }

  private bindInputCallbacks(): void {
    this.input.onFirstGesture = () => {
      this.audio.unlock();
    };
    this.input.onCameraSwitch = () => {
      if (this.currentScreen === 'playing') {
        this.cycleCameraMode();
      }
    };
    this.input.onResetVehicle = () => {
      if (this.currentScreen === 'playing') {
        this.resetPlayerToRoad();
      }
    };
    this.input.onPauseToggle = () => {
      if (this.currentScreen === 'playing') {
        this.setScreen('paused');
      } else if (this.currentScreen === 'paused') {
        this.setScreen('playing');
      }
    };
    this.input.onInteract = () => {
      if (this.currentScreen === 'playing') {
        this.triggerNearbyInteraction();
      }
    };
  }

  private handleResize = (): void => {
    const { width, height } = this.apexRenderer.resize();
    this.cameraMgr.setAspect(width, height);
  };

  public unlockAudio(): void {
    this.audio.unlock();
  }

  public setScreen(screen: ScreenMode): void {
    this.currentScreen = screen;
    useApexStore.getState().setScreen(screen);

    const inGarageView = screen === 'garage' || screen === 'collection';
    this.garageStageGroup.visible = inGarageView;
    this.world.chunkGroup.visible = !inGarageView;
    this.world.roadGroup.visible = !inGarageView;
    this.world.markerGroup.visible = !inGarageView;
    this.sky.waterMesh.visible = !inGarageView;

    if (inGarageView && this.garageShowcaseId) {
      this.rebuildGarageVehicle(this.garageShowcaseId);
    }
  }

  public startFreeRoam(): void {
    this.audio.unlock();
    this.races.abortRace();
    this.setScreen('playing');
    this.cameraMgr.snapToVehicle(this.playerBody);
    useApexStore.getState().showToast('Free Roam — Drive to glowing markers to start events or enter garages');
  }

  public startRaceEvent(eventId: string): void {
    this.audio.unlock();
    const ev = getRaceEvent(eventId);
    if (!ev) return;
    this.police.clearPursuit();
    this.races.startRace(ev, this.playerBody);
    this.lastCountdownVal = -1;
    this.setScreen('playing');
    this.world.updateStreaming(this.playerBody.x, this.playerBody.z);
    this.cameraMgr.snapToVehicle(this.playerBody);
    useApexStore.getState().showToast(`${ev.name} — Grid Ready`);
  }

  public restartCurrentRace(): void {
    if (this.races.currentEvent) {
      this.startRaceEvent(this.races.currentEvent.id);
    } else {
      this.resetPlayerToRoad();
      this.setScreen('playing');
    }
  }

  public exitRaceToFreeRoam(): void {
    this.races.abortRace();
    this.setScreen('playing');
  }

  public resetPlayerToRoad(): void {
    const q = this.world.roads.queryClosestRoad(this.playerBody.x, this.playerBody.z);
    const t = q.t;
    const x = q.segment.a.x + (q.segment.b.x - q.segment.a.x) * t;
    const z = q.segment.a.z + (q.segment.b.z - q.segment.a.z) * t;
    const y = this.world.terrain.getHeightAt(x, z);
    const yaw = Math.atan2(q.segment.dirX, q.segment.dirZ);
    this.playerBody.reset(x, y, z, yaw);
    this.playerMesh.damage.repair();
    this.cameraMgr.snapToVehicle(this.playerBody);
    useApexStore.getState().showToast('Vehicle reset to nearest road');
  }

  public cycleCameraMode(): CameraMode {
    const next = this.cameraMgr.cycleMode();
    this.updateSettings({ cameraMode: next });
    return next;
  }

  public addGarageOrbit(dx: number, dy: number): void {
    this.cameraMgr.addGarageOrbitDelta(dx, dy);
  }

  private spawnPlayerVehicle(vehicleId: string, x: number, z: number, yaw: number): void {
    if (this.playerMesh) {
      this.scene.remove(this.playerMesh.root);
      this.playerMesh.dispose();
    }
    const baseSpec = getVehicleSpec(vehicleId);
    const custom = this.profile.customizations[vehicleId] || getVehicleDefaultCustom(vehicleId);
    const eff = computeEffectiveSpec(baseSpec, custom.upgrades);

    this.playerMesh = new VehicleMesh(baseSpec, custom, this.textures.contactShadow, {
      isPlayer: true,
      castShadow: !this.apexRenderer.isSoftwareGl,
    });
    const y = this.world.terrain.getHeightAt(x, z);
    this.playerBody = new VehiclePhysicsBody(eff, x, y, z, yaw);
    this.playerMesh.root.position.set(x, y, z);
    this.playerMesh.root.rotation.y = yaw;
    this.scene.add(this.playerMesh.root);
    this.cameraMgr.snapToVehicle(this.playerBody);
  }

  public rebuildGarageVehicle(vehicleId: string): void {
    this.garageShowcaseId = vehicleId;
    useApexStore.getState().setSelectedGarageVehicleId(vehicleId);
    if (this.garageMesh) {
      this.garageStageGroup.remove(this.garageMesh.root);
      this.garageMesh.dispose();
    }
    const baseSpec = getVehicleSpec(vehicleId);
    const custom = this.profile.customizations[vehicleId] || getVehicleDefaultCustom(vehicleId);
    this.garageMesh = new VehicleMesh(baseSpec, custom, this.textures.contactShadow, {
      isPlayer: false,
      castShadow: !this.apexRenderer.isSoftwareGl,
    });
    this.garageMesh.root.position.set(0, 0, 0);
    this.garageStageGroup.add(this.garageMesh.root);
  }

  public selectActiveVehicle(vehicleId: string): void {
    if (!this.profile.ownedVehicles.includes(vehicleId)) return;
    this.profile = { ...this.profile, activeVehicleId: vehicleId };
    this.spawnPlayerVehicle(vehicleId, this.playerBody.x, this.playerBody.z, this.playerBody.yaw);
    this.rebuildGarageVehicle(vehicleId);
    this.commitProfile();
    useApexStore.getState().showToast(`Selected ${getVehicleSpec(vehicleId).name}`);
  }

  public purchaseVehicle(vehicleId: string): boolean {
    const spec = getVehicleSpec(vehicleId);
    if (this.profile.ownedVehicles.includes(vehicleId)) {
      this.selectActiveVehicle(vehicleId);
      return true;
    }
    if (this.profile.credits < spec.price) {
      useApexStore.getState().showToast('Not enough credits');
      return false;
    }
    this.profile = {
      ...this.profile,
      credits: this.profile.credits - spec.price,
      ownedVehicles: [...this.profile.ownedVehicles, vehicleId],
      activeVehicleId: vehicleId,
      customizations: {
        ...this.profile.customizations,
        [vehicleId]: getVehicleDefaultCustom(vehicleId),
      },
    };
    this.spawnPlayerVehicle(vehicleId, this.playerBody.x, this.playerBody.z, this.playerBody.yaw);
    this.rebuildGarageVehicle(vehicleId);
    this.commitProfile();
    this.audio.playCheckpoint(true);
    useApexStore.getState().showToast(`Purchased ${spec.name}`);
    return true;
  }

  public updateVehicleCustomization(vehicleId: string, partial: Partial<VehicleCustomization>): void {
    const existing = this.profile.customizations[vehicleId] || getVehicleDefaultCustom(vehicleId);
    const next: VehicleCustomization = {
      ...existing,
      ...partial,
      upgrades: partial.upgrades ? { ...partial.upgrades } : { ...existing.upgrades },
    };

    // Charge for cosmetic unlock changes if owned
    if (this.profile.ownedVehicles.includes(vehicleId)) {
      let cost = 0;
      if (partial.spoilerStyle !== undefined && partial.spoilerStyle !== existing.spoilerStyle) {
        cost += COSMETIC_PRICES.spoiler[partial.spoilerStyle] || 0;
      }
      if (partial.bodyKit !== undefined && partial.bodyKit !== existing.bodyKit) {
        cost += COSMETIC_PRICES.bodyKit[partial.bodyKit] || 0;
      }
      if (partial.rimStyle !== undefined && partial.rimStyle !== existing.rimStyle) {
        cost += COSMETIC_PRICES.rimStyle[partial.rimStyle] || 0;
      }
      if (cost > 0 && this.profile.credits < cost) {
        useApexStore.getState().showToast(`Need ${cost.toLocaleString()} CR for this part`);
        return;
      }
      this.profile = {
        ...this.profile,
        credits: Math.max(0, this.profile.credits - cost),
        customizations: {
          ...this.profile.customizations,
          [vehicleId]: next,
        },
      };
      if (vehicleId === this.profile.activeVehicleId) {
        const eff = computeEffectiveSpec(getVehicleSpec(vehicleId), next.upgrades);
        this.playerBody.setSpec(eff);
        this.playerMesh.applyCustomization(next);
      }
      if (this.garageMesh && this.garageShowcaseId === vehicleId) {
        this.garageMesh.applyCustomization(next);
      }
      this.commitProfile();
    }
  }

  public purchaseUpgrade(vehicleId: string, category: keyof UpgradeLevels): boolean {
    if (!this.profile.ownedVehicles.includes(vehicleId)) return false;
    const existing = this.profile.customizations[vehicleId] || getVehicleDefaultCustom(vehicleId);
    const level = existing.upgrades[category];
    const cost = getUpgradeCost(category, level);
    if (cost === null) return false;
    if (this.profile.credits < cost) {
      useApexStore.getState().showToast(`Need ${cost.toLocaleString()} CR`);
      return false;
    }
    const nextUpgrades: UpgradeLevels = { ...existing.upgrades, [category]: level + 1 };
    const nextCustom: VehicleCustomization = { ...existing, upgrades: nextUpgrades };
    this.profile = {
      ...this.profile,
      credits: this.profile.credits - cost,
      customizations: {
        ...this.profile.customizations,
        [vehicleId]: nextCustom,
      },
    };
    if (vehicleId === this.profile.activeVehicleId) {
      this.playerBody.setSpec(computeEffectiveSpec(getVehicleSpec(vehicleId), nextUpgrades));
    }
    this.commitProfile();
    this.audio.playCheckpoint(false);
    useApexStore.getState().showToast(`Upgraded ${category} to Level ${level + 1}`);
    return true;
  }

  public repairActiveVehicle(): void {
    this.playerMesh.damage.repair();
    useApexStore.getState().showToast('Vehicle repaired');
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    const merged: GameSettings = {
      ...this.profile.settings,
      ...partial,
      audio: {
        ...this.profile.settings.audio,
        ...(partial.audio || {}),
      },
    };
    this.profile = { ...this.profile, settings: merged };
    this.applyAllSettings(merged);
    useApexStore.getState().updateSettingsLocal(merged);
    this.scheduleSave();
  }

  private applyAllSettings(s: GameSettings): void {
    this.apexRenderer.applyQuality(s.quality);
    this.lighting.applyQuality(s.quality, this.apexRenderer.isSoftwareGl);
    this.world.applyQuality(s.quality, this.playerBody?.x || 0, this.playerBody?.z || 0);
    this.traffic.applyQuality(s.quality);
    this.dayNight.setPreset(s.timeOfDay);
    this.dayNight.dynamicEnabled = s.dynamicTime;
    this.weather.setWeather(s.weather);
    this.cameraMgr.setMode(s.cameraMode);
    this.audio.applySettings(s.audio);
  }

  public async resetSaveData(): Promise<void> {
    this.profile = await this.saveManager.resetProfile();
    this.races.abortRace();
    this.police.clearPursuit();
    this.applyAllSettings(this.profile.settings);
    this.spawnPlayerVehicle(this.profile.activeVehicleId, 0, 18, 0);
    this.rebuildGarageVehicle(this.profile.activeVehicleId);
    useApexStore.getState().setProfile(this.profile);
    useApexStore.getState().showToast('Save data reset');
  }

  private commitProfile(): void {
    useApexStore.getState().setProfile({ ...this.profile });
    this.scheduleSave();
  }

  private scheduleSave(): void {
    if (this.saveDebounceTimer !== null) clearTimeout(this.saveDebounceTimer);
    this.saveDebounceTimer = window.setTimeout(() => {
      void this.saveManager.saveProfile(this.profile);
      this.saveDebounceTimer = null;
    }, 350);
  }

  private getNearbyPrompt(): NearbyPrompt | null {
    if (this.races.active) return null;
    const px = this.playerBody.x;
    const pz = this.playerBody.z;
    for (const g of this.world.roads.garages) {
      if (Math.hypot(px - g.x, pz - g.z) < 11) {
        return { kind: 'garage', id: g.id, title: g.name, subtitle: 'Press E to customize vehicle' };
      }
    }
    for (const ev of RACE_EVENTS) {
      const start = ev.waypoints[0];
      if (Math.hypot(px - start.x, pz - start.z) < 13) {
        return { kind: 'race', id: ev.id, title: ev.name, subtitle: `Press E to start ${ev.type}` };
      }
    }
    return null;
  }

  public triggerNearbyInteraction(): void {
    const prompt = this.getNearbyPrompt();
    if (!prompt) return;
    if (prompt.kind === 'garage') {
      this.garageShowcaseId = this.profile.activeVehicleId;
      this.setScreen('garage');
    } else {
      this.startRaceEvent(prompt.id);
    }
  }

  private fixedStep = (dt: number): void => {
    if (!this.initialized) return;
    this.perf.beginPhysics();

    const playing = this.currentScreen === 'playing';
    const settings = this.profile.settings;
    const timeCfg = this.dayNight.update(playing ? dt : 0);
    const weatherCfg = this.weather.update(dt);

    if (playing) {
      const rawInput = this.input.sampleVehicleInput(settings.touchSensitivity);
      const input = this.races.isCountdownBlocking()
        ? { ...emptyVehicleInput(), throttle: rawInput.throttle * 0.2 }
        : rawInput;

      const stepRes = this.physics.stepVehicle(
        this.playerBody,
        dt,
        this.races.isCountdownBlocking() ? { ...input, throttle: 0, brake: 1 } : input,
        settings.handling,
        weatherCfg.gripMultiplier,
        settings.manualTransmission
      );

      if (stepRes.hitStatic && stepRes.impactIntensity > 1.4) {
        this.playerMesh.damage.applyImpact(
          this.playerBody.lastImpactLocalX,
          this.playerBody.lastImpactLocalZ,
          stepRes.impactIntensity
        );
        this.audio.playCollision(stepRes.impactIntensity);
      }

      if (this.playerBody.justShifted) {
        this.audio.playShift();
      }

      // Accumulate distance
      this.profile.totalDistanceKm += (this.playerBody.forwardSpeed * dt) / 1000;

      // Update race manager
      const prevBest = this.races.currentEvent
        ? this.profile.completedRaces[this.races.currentEvent.id]?.bestTimeMs
        : undefined;
      const raceStep = this.races.update(
        dt,
        this.playerBody,
        this.playerBody.spec.name,
        this.physics,
        timeCfg.nightFactor,
        weatherCfg.gripMultiplier,
        prevBest
      );
      if (raceStep.checkpointPassed && !raceStep.finishedSummary) {
        this.audio.playCheckpoint(false);
      }
      if (raceStep.maxImpact > 1.5) {
        this.audio.playCollision(raceStep.maxImpact);
      }

      // Countdown beep cues
      if (this.races.active) {
        const cd = this.races.getHUDState(this.playerBody, this.playerBody.spec.name).countdown;
        if (cd !== this.lastCountdownVal && cd >= 0 && cd <= 3) {
          this.lastCountdownVal = cd;
          this.audio.playCountdown(cd === 0);
        }
      }

      if (raceStep.finishedSummary) {
        const s = raceStep.finishedSummary;
        const nextXp = this.profile.xp + s.xpEarned;
        const prevRec = this.profile.completedRaces[s.eventId];
        this.profile = {
          ...this.profile,
          credits: this.profile.credits + s.creditsEarned,
          xp: nextXp,
          level: xpToLevel(nextXp),
          totalDriftScore: this.profile.totalDriftScore + s.driftScore,
          completedRaces: {
            ...this.profile.completedRaces,
            [s.eventId]: {
              bestTimeMs: prevRec ? Math.min(prevRec.bestTimeMs, s.timeMs) : s.timeMs,
              bestPosition: prevRec ? Math.min(prevRec.bestPosition, s.playerPosition) : s.playerPosition,
              wins: (prevRec?.wins || 0) + (s.playerPosition === 1 ? 1 : 0),
            },
          },
          bestDriftScores:
            s.driftScore > (this.profile.bestDriftScores[s.eventId] || 0)
              ? { ...this.profile.bestDriftScores, [s.eventId]: s.driftScore }
              : this.profile.bestDriftScores,
        };
        this.commitProfile();
        this.audio.playCheckpoint(true);
        useApexStore.getState().setLastResult(s);
        this.setScreen('results');
      }

      // Traffic AI
      const trafficImpact = this.traffic.update(
        dt,
        this.playerBody,
        this.physics,
        timeCfg.nightFactor,
        !this.races.active || this.races.currentEvent?.type !== 'drag'
      );
      if (trafficImpact > 1.5) {
        this.playerMesh.damage.applyImpact(0, 0.8, trafficImpact);
        this.audio.playCollision(trafficImpact);
      }

      // Police AI
      const policeRes = this.police.update(
        dt,
        this.playerBody,
        this.physics,
        timeCfg.nightFactor,
        this.races.active,
        this.races.currentEvent?.type !== 'timeTrial' && this.races.currentEvent?.type !== 'drag'
      );
      if (policeRes.maxImpact > 1.5) {
        this.audio.playCollision(policeRes.maxImpact);
      }

      // Region discovery
      const region = this.world.roads.getRegionAt(this.playerBody.x, this.playerBody.z);
      if (!this.profile.discoveredRegions.includes(region)) {
        this.profile = {
          ...this.profile,
          discoveredRegions: [...this.profile.discoveredRegions, region],
          credits: this.profile.credits + 2500,
        };
        this.commitProfile();
        useApexStore.getState().showToast(`Discovered ${REGION_INFO[region].label} (+2,500 CR)`);
      }

      // Tire smoke & wet spray particles
      this.smokeTimer += dt;
      if (
        this.smokeTimer > 0.045 &&
        (this.playerBody.isDrifting || (weatherCfg.sprayAmount > 0.2 && this.playerBody.speedKmh > 55))
      ) {
        this.smokeTimer = 0;
        const isSpray = weatherCfg.sprayAmount > 0.2 && !this.playerBody.isDrifting;
        for (const side of [-0.85, 0.85]) {
          const wx = this.playerBody.x - Math.sin(this.playerBody.yaw) * 1.45 + Math.cos(this.playerBody.yaw) * side;
          const wz = this.playerBody.z - Math.cos(this.playerBody.yaw) * 1.45 - Math.sin(this.playerBody.yaw) * side;
          this.particles.spawnSmoke(
            wx,
            this.playerBody.y + 0.25,
            wz,
            (Math.random() - 0.5) * 1.4,
            0.8 + Math.random() * 0.9,
            (Math.random() - 0.5) * 1.4,
            isSpray
          );
        }
      }

      // Audio synthesis update
      this.audio.update(
        this.playerBody.rpm,
        this.playerBody.spec.maxRpm,
        this.playerBody.throttleApplied,
        this.playerBody.tireSlip,
        this.playerBody.speedKmh,
        weatherCfg.rainIntensity,
        true
      );
    } else {
      // Keep audio muted outside active driving
      this.audio.update(900, 8000, 0, 0, 0, weatherCfg.rainIntensity, false);
    }

    this.perf.endPhysics();
  };

  private renderFrame = (frameDt: number, alpha: number): void => {
    if (!this.initialized) return;

    const timeCfg = this.dayNight.update(0);
    const weatherCfg = this.weather.update(0);
    const inGarageView = this.currentScreen === 'garage' || this.currentScreen === 'collection';

    // Interpolate player mesh pose from physics snapshots
    const b = this.playerBody;
    const ix = lerp(b.prev.x, b.x, alpha);
    const iy = lerp(b.prev.y, b.y, alpha);
    const iz = lerp(b.prev.z, b.z, alpha);
    const iyaw = lerpAngle(b.prev.yaw, b.yaw, alpha);

    this.playerMesh.root.position.set(ix, iy, iz);
    this.playerMesh.root.rotation.set(b.groundPitchRad, iyaw, b.groundRollRad, 'YXZ');
    this.playerMesh.updateVisuals(
      frameDt,
      b.steerAngle,
      b.wheelSpinRad,
      b.brakeApplied > 0.2,
      timeCfg.nightFactor,
      b.pitchRad,
      b.rollRad,
      b.suspCompressions
    );

    // Update world streaming & atmosphere
    this._followPos.set(ix, iy, iz);
    if (inGarageView) {
      this.lighting.updateAtmosphere(timeCfg, weatherCfg, this.apexRenderer.renderer, GARAGE_STAGE_POS);
      this.cameraMgr.updateShowcase(GARAGE_STAGE_POS, frameDt, this.currentScreen === 'collection', 7.0);
      this.garageMesh?.updateVisuals(frameDt, 0.22, 0, false, 0.45, 0, 0, [0, 0, 0, 0]);
    } else {
      this.world.updateStreaming(ix, iz);
      const { sunDirection } = this.lighting.updateAtmosphere(
        timeCfg,
        weatherCfg,
        this.apexRenderer.renderer,
        this._followPos
      );
      this.sky.update(this._followPos, timeCfg, weatherCfg, sunDirection, this.scene);
      this.world.updateVisuals(frameDt, timeCfg.nightFactor, weatherCfg.roadWetness);
      this.particles.update(frameDt, this._followPos, weatherCfg.rainIntensity);

      if (this.currentScreen === 'menu' || this.currentScreen === 'races' || this.currentScreen === 'credits') {
        this.cameraMgr.updateShowcase(this._followPos, frameDt, true, 8.2);
      } else {
        this.cameraMgr.updateDriving(this.playerBody, this.collisions, frameDt);
      }
    }

    this.apexRenderer.render(this.scene, this.cameraMgr.camera);
    this.perf.tickFrame(frameDt, this.apexRenderer.getDrawCalls());

    // Push throttled HUD snapshot to React
    this.hudTimer += frameDt;
    if (this.hudTimer >= 0.06) {
      this.hudTimer = 0;
      const region = this.world.roads.getRegionAt(b.x, b.z);
      const minimapEntities: MinimapEntity[] = [];

      for (const g of this.world.roads.garages) {
        minimapEntities.push({ x: g.x, z: g.z, yaw: 0, kind: 'garage' });
      }
      for (const ev of RACE_EVENTS) {
        minimapEntities.push({ x: ev.waypoints[0].x, z: ev.waypoints[0].z, yaw: 0, kind: 'event' });
      }
      const nextWp = this.races.checkpoints.getCurrentTarget();
      if (nextWp) {
        minimapEntities.push({ x: nextWp.x, z: nextWp.z, yaw: 0, kind: 'checkpoint' });
      }
      for (const op of this.races.opponents) {
        minimapEntities.push({ x: op.body.x, z: op.body.z, yaw: op.body.yaw, kind: 'opponent' });
      }
      for (const tv of this.traffic.vehicles) {
        minimapEntities.push({ x: tv.body.x, z: tv.body.z, yaw: tv.body.yaw, kind: 'traffic' });
      }
      for (const pu of this.police.getActivePositions()) {
        minimapEntities.push({ x: pu.x, z: pu.z, yaw: pu.yaw, kind: 'police' });
      }

      useApexStore.getState().updateHud({
        speedKmh: b.speedKmh,
        rpm: b.rpm,
        maxRpm: b.spec.maxRpm,
        gear: b.gear,
        throttle: b.throttleApplied,
        brake: b.brakeApplied,
        handbrake: b.tireSlip > 0.7,
        driftAngleDeg: b.driftAngleDeg,
        region,
        regionLabel: REGION_INFO[region].label,
        timeLabel: this.dayNight.getTimeLabel(),
        damageAverage: this.playerMesh.damage.getAverageDamage(),
        cameraMode: this.cameraMgr.mode,
        race: this.races.getHUDState(b, b.spec.name),
        pursuit: {
          active: this.police.active,
          heatLevel: this.police.heatLevel,
          evading: this.police.evading,
          evadeProgress: Math.min(1, this.police.evadeTimer / 8),
          unitsInRange: this.police.getActivePositions().length,
        },
        nearbyPrompt: this.currentScreen === 'playing' ? this.getNearbyPrompt() : null,
        playerX: b.x,
        playerZ: b.z,
        playerYaw: b.yaw,
        minimapEntities,
        fps: this.perf.fps,
        drawCalls: this.perf.drawCalls,
        physicsMs: this.perf.physicsTimeMs,
        audioUnlocked: this.audio.unlocked,
      });
    }
  };

  public getRoadSegmentsForMinimap() {
    return this.world.roads.segments;
  }

  public getVehicleRegistry() {
    return VEHICLE_REGISTRY;
  }

  public dispose(): void {
    this.disposed = true;
    this.loop.stop();
    window.removeEventListener('resize', this.handleResize);
    this.input.dispose();
    this.traffic.dispose();
    this.police.dispose();
    this.races.dispose();
    this.world.dispose();
    this.particles.dispose();
    this.sky.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.apexRenderer.dispose();
  }
}
