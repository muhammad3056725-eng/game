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
import { ApexRenderer, detectSoftwareWebGL } from '../rendering/Renderer';
import { getRaceEvent, RACE_EVENTS } from '../racing/RaceEvent';
import { RaceManager } from '../racing/RaceManager';
import { AdaptiveQualityGovernor, detectDeviceCapability, DeviceCapabilityReport } from '../utils/DeviceTier';
import { lerp, lerpAngle } from '../utils/MathUtils';
import { PerformanceMonitor } from '../utils/PerformanceMonitor';
import { createProceduralTextures, ProceduralTexturePack } from '../utils/ProceduralTextures';
import { VehicleMesh } from '../vehicles/Vehicle';
import { computeEffectiveSpec } from '../vehicles/VehicleConfig';
import { emptyVehicleInput } from '../vehicles/VehicleController';
import { DEFAULT_ACTIVE_VEHICLE_ID, getVehicleDefaultCustom, getVehicleSpec, VEHICLE_REGISTRY } from '../vehicles/VehicleRegistry';
import { DayNightCycle } from '../world/DayNightCycle';
import { WeatherSystem } from '../world/Weather';
import { WorldManager } from '../world/WorldManager';
import { MAP_DEFS, MAX_PHYSICS_STEPS, QUALITY_PROFILES, REGION_INFO } from './GameConfig';
import { GameLoop } from './GameLoop';
import { useApexStore } from './store';
import {
  CameraMode,
  MapId,
  GameSettings,
  GarageCameraPreset,
  GarageTheme,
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
  private readonly deviceCap: DeviceCapabilityReport;
  private readonly adaptiveGov: AdaptiveQualityGovernor;

  private playerMesh!: VehicleMesh;
  private playerBody!: VehiclePhysicsBody;
  private garageMesh: VehicleMesh | null = null;
  private garageStageGroup = new THREE.Group();
  private garageKeyLight!: THREE.PointLight;
  private garageCoolLight!: THREE.PointLight;
  private garageFloorMat!: THREE.MeshStandardMaterial;
  private garageWallMat!: THREE.MeshStandardMaterial;
  private garageRimMat!: THREE.MeshBasicMaterial;
  private garageStripMats: THREE.MeshBasicMaterial[] = [];
  private garageShowcaseId = DEFAULT_ACTIVE_VEHICLE_ID;
  public garageTheme: GarageTheme = 'studio';
  public garageLightsOn = true;
  public garageBrakesOn = false;
  public garageSpin = true;
  private garageRevBoost = 0;

  private profile!: PlayerProfile;
  private hudTimer = 0;
  private lastCountdownVal = -1;
  private smokeTimer = 0;
  private emberTimer = 0;
  private takedownCount = 0;
  private takedownLabel: string | null = null;
  private takedownBannerTimer = 0;
  private stuntLabel: string | null = null;
  private stuntBannerTimer = 0;
  private airTimeSec = 0;
  private liveDriftPoints = 0;
  private driftCombo = 1;
  private driftGraceTimer = 0;
  private launchRpmNorm = 0;
  private wasCountdownBlocking = false;
  private nearMissCooldowns = new WeakMap<object, number>();
  private saveDebounceTimer: number | null = null;
  private disposed = false;
  private initialized = false;
  private currentScreen: ScreenMode = 'loading';
  private _followPos = new THREE.Vector3();
  private _interpPose = { x: 0, y: 0, z: 0, yaw: 0 };

  constructor(container: HTMLElement) {
    useApexStore.getState().setLoading(12, 'Initializing renderer');

    // Detect BEFORE building anything: low-end devices must never pay
    // Medium world/texture/shadow costs during boot.
    this.deviceCap = detectDeviceCapability(detectSoftwareWebGL());
    const bootQuality = this.deviceCap.tier;
    this.apexRenderer = new ApexRenderer(container, bootQuality, {
      onContextLost: () => {
        useApexStore.getState().setWebglError('Graphics context was lost. Restoring...');
      },
      onContextRestored: () => {
        useApexStore.getState().setWebglError(null);
      },
    });
    this.apexRenderer.applyEnvironment(this.scene);
    this.adaptiveGov = new AdaptiveQualityGovernor(this.deviceCap.tier);

    useApexStore.getState().setLoading(30, 'Synthesizing procedural materials');
    this.textures = createProceduralTextures(
      Math.min(this.apexRenderer.getMaxAnisotropy(), QUALITY_PROFILES[bootQuality].anisotropy)
    );

    this.lighting = new LightingRig(this.scene, bootQuality, this.apexRenderer.isSoftwareGl);
    this.sky = new EnvironmentSky(this.scene, this.textures.waterNormalMap);

    const q = QUALITY_PROFILES[bootQuality];
    this.particles = new ParticleSystem(this.scene, this.textures.smokeSprite, q.smokePoolSize, q.rainCount);

    useApexStore.getState().setLoading(54, 'Constructing Apex City world');
    const bootMapId: MapId = useApexStore.getState().profile?.settings?.selectedMapId ?? 'passo-sera';
    this.world = new WorldManager(this.scene, this.textures, this.collisions, bootQuality, RACE_EVENTS, bootMapId);
    this.physics = new PhysicsWorld(this.collisions, this.world.roads, this.world.terrain);
    this.weather = new WeatherSystem('clear');
    this.dayNight = new DayNightCycle('goldenHour', false);

    const aspect = (container.clientWidth || window.innerWidth) / Math.max(1, container.clientHeight || window.innerHeight);
    this.cameraMgr = new CameraManager(aspect);
    this.cameraMgr.applyQuality(QUALITY_PROFILES[bootQuality].farPlane);

    useApexStore.getState().setLoading(74, 'Spawning traffic and race systems');
    this.traffic = new TrafficManager(
      this.scene,
      this.world.roads,
      this.world.terrain,
      this.textures.contactShadow,
      bootQuality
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
    window.addEventListener('keydown', this.handleGlobalKey);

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
   try {
    useApexStore.getState().setLoading(82, 'Loading player save');
    this.profile = await this.saveManager.loadProfile();
    if (this.disposed) return;

    useApexStore.getState().setLoading(90, 'Loading 3D map landmarks');
    await Promise.race([this.world.loadRealMapModels(), new Promise<void>((r)=>setTimeout(r,15000))]); // asset hang must not trap loading screen; procedural world is fallback
    if (this.disposed) return;

    if (this.profile.settings.autoQuality !== false) {
      this.profile = {
        ...this.profile,
        settings: {
          ...this.profile.settings,
          quality: this.deviceCap.tier,
          autoQuality: true,
        },
      };
    }

    this.applyAllSettings(this.profile.settings);
    this.spawnPlayerVehicle(this.profile.activeVehicleId, 0, 18, 0);
    await Promise.race([this.playerMesh.readyPromise, new Promise<void>((r)=>setTimeout(r,15000))]);
    if (this.disposed) return;
    this.rebuildGarageVehicle(this.profile.activeVehicleId);
    this.garageShowcaseId = this.profile.activeVehicleId;

    // Pre-compile GLSL shaders once on real GPUs so driving across new chunks/models never hitches
    if (!this.apexRenderer.isSoftwareGl) {
      this.apexRenderer.renderer.compile(this.scene, this.cameraMgr.camera);
    }

    useApexStore.getState().setProfile(this.profile);
    useApexStore.getState().setLoading(100, 'Ready');
    useApexStore.getState().setScreen('menu');
    this.currentScreen = 'menu';
    this.initialized = true;

    this.loop.start();
   } catch (err) {
    console.error('APEX boot failed', err);
    if (!this.disposed) {
      useApexStore.getState().setWebglError('Startup hit an error — reload to retry. Your save was not overwritten.');
      useApexStore.getState().setLoading(100, 'Startup error');
    }
   }
  }

  private buildGarageStage(): void {
    this.garageStageGroup.position.copy(GARAGE_STAGE_POS);

    // Showroom polished floor
    this.garageFloorMat = new THREE.MeshStandardMaterial({
      map: this.textures.garageFloorMap,
      roughness: 0.24,
      metalness: 0.35,
    });
    const floor = new THREE.Mesh(
      new THREE.CylinderGeometry(16, 16, 0.3, 48),
      this.garageFloorMat
    );
    floor.position.y = -0.15;
    floor.receiveShadow = true;
    this.garageStageGroup.add(floor);

    // Rotating turntable rim accent
    this.garageRimMat = new THREE.MeshBasicMaterial({ color: 0xf59e0b, side: THREE.DoubleSide });
    const rim = new THREE.Mesh(
      new THREE.RingGeometry(4.0, 4.18, 48),
      this.garageRimMat
    );
    rim.rotation.x = -Math.PI / 2;
    rim.position.y = 0.02;
    this.garageStageGroup.add(rim);

    // Architectural backdrop ring
    this.garageWallMat = new THREE.MeshStandardMaterial({
      color: 0x11151d,
      roughness: 0.85,
      metalness: 0.2,
      side: THREE.BackSide,
    });
    const wall = new THREE.Mesh(
      new THREE.CylinderGeometry(15.5, 15.5, 8.5, 32, 1, true),
      this.garageWallMat
    );
    wall.position.y = 4.2;
    this.garageStageGroup.add(wall);

    // Overhead LED strip bars
    this.garageStripMats = [];
    for (let i = -2; i <= 2; i++) {
      const stripMat = new THREE.MeshBasicMaterial({ color: 0xf1f5f9 });
      this.garageStripMats.push(stripMat);
      const strip = new THREE.Mesh(new THREE.BoxGeometry(0.18, 0.08, 12), stripMat);
      strip.position.set(i * 2.2, 6.2, 0);
      this.garageStageGroup.add(strip);
    }

    // Studio key & rim point lights (disabled outside garage so world shader skips them!)
    this.garageKeyLight = new THREE.PointLight(0xfff4e0, 110, 40, 1.35);
    this.garageKeyLight.position.set(6, 5.5, 6);
    this.garageKeyLight.visible = false;
    this.garageCoolLight = new THREE.PointLight(0x9bc7ff, 70, 40, 1.35);
    this.garageCoolLight.position.set(-6, 4.8, -5);
    this.garageCoolLight.visible = false;
    this.garageStageGroup.add(this.garageKeyLight, this.garageCoolLight);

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

  private handleGlobalKey = (e: KeyboardEvent): void => {
    if (e.key === 'F3') {
      e.preventDefault();
      useApexStore.getState().togglePerfOverlay();
    }
  };

  public unlockAudio(): void {
    this.audio.unlock();
  }

  public setScreen(screen: ScreenMode): void {
    this.currentScreen = screen;
    this.input.clearAll();
    useApexStore.getState().setScreen(screen);

    const inGarageView = screen === 'garage' || screen === 'collection';
    this.garageStageGroup.visible = inGarageView;
    this.garageKeyLight.visible = inGarageView;
    this.garageCoolLight.visible = inGarageView;
    this.world.chunkGroup.visible = !inGarageView;
    this.world.roadGroup.visible = !inGarageView;
    this.world.markerGroup.visible = !inGarageView;
    this.sky.waterMesh.visible = !inGarageView;
    this.sky.vistaRing.visible = !inGarageView;

    if (inGarageView && this.garageShowcaseId) {
      this.rebuildGarageVehicle(this.garageShowcaseId);
    } else if (screen === 'playing' && this.playerBody) {
      this.cameraMgr.snapToVehicle(this.playerBody);
    }
  }

  public getActiveMapId(): MapId {
    return this.world.mapId;
  }

  public async switchMap(mapId: MapId): Promise<void> {
    if (this.world.mapId === mapId) return;
    const mapDef = MAP_DEFS[mapId];
    const quality = useApexStore.getState().profile?.settings.quality ?? 'medium';

    // Stop any running event & clear old world
    this.races.abortRace();
    this.police.clearPursuit();
    this.traffic.dispose();
    this.races.dispose();
    this.world.dispose();

    // Rebuild world & dependent systems for the new map
    this.world = new WorldManager(this.scene, this.textures, this.collisions, quality, RACE_EVENTS, mapId);
    this.physics = new PhysicsWorld(this.collisions, this.world.roads, this.world.terrain);
    this.traffic = new TrafficManager(
      this.scene,
      this.world.roads,
      this.world.terrain,
      this.textures.contactShadow,
      quality
    );
    this.police = new PoliceSystem(this.scene, this.world.terrain, this.textures.contactShadow);
    this.races = new RaceManager(this.scene, this.world.terrain, this.textures.contactShadow);

    // Apply map's signature lighting/weather mood & save selection
    this.dayNight.setPreset(mapDef.defaultTimeOfDay);
    this.weather.setWeather(mapDef.defaultWeather);
    this.updateSettings({
      selectedMapId: mapId,
      timeOfDay: mapDef.defaultTimeOfDay,
      weather: mapDef.defaultWeather,
    });

    // Place player at the new map's scenic spawn
    if (this.playerBody) {
      const sy = this.world.terrain.getHeightAt(mapDef.spawnX, mapDef.spawnZ);
      this.playerBody.x = mapDef.spawnX;
      this.playerBody.y = sy;
      this.playerBody.z = mapDef.spawnZ;
      this.playerBody.yaw = mapDef.spawnYaw;
      this.playerBody.vx = 0;
      this.playerBody.vy = 0;
      this.playerBody.vz = 0;
      this.world.updateStreaming(mapDef.spawnX, mapDef.spawnZ, true);
      this.cameraMgr.snapToVehicle(this.playerBody);
    }

    useApexStore.getState().showToast(`Loaded ${mapDef.name} (${mapDef.sizeLabel})`);
    await Promise.race([this.world.loadRealMapModels(), new Promise<void>((r) => setTimeout(r, 12000))]);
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
    this.wasCountdownBlocking = true;
    this.launchRpmNorm = 0;
    this.airTimeSec = 0;
    this.liveDriftPoints = 0;
    this.driftCombo = 1;
    this.driftGraceTimer = 0;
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

  public setCameraMode(mode: CameraMode): void {
    this.cameraMgr.setMode(mode);
    this.updateSettings({ cameraMode: mode });
  }

  public setGarageCameraPreset(preset: GarageCameraPreset): void {
    this.cameraMgr.setGaragePreset(preset);
    if (this.garageMesh) {
      this.garageMesh.setInteriorCameraActive(preset === 'interior');
    }
  }

  public setGarageTheme(theme: GarageTheme): void {
    this.garageTheme = theme;
    if (theme === 'studio') {
      this.garageFloorMat.color.setHex(0xffffff);
      this.garageFloorMat.roughness = 0.24;
      this.garageWallMat.color.setHex(0x11151d);
      this.garageRimMat.color.setHex(0xf59e0b);
      this.garageKeyLight.color.setHex(0xfff4e0);
      this.garageKeyLight.intensity = 110;
      this.garageCoolLight.color.setHex(0x9bc7ff);
      this.garageCoolLight.intensity = 70;
      this.garageStripMats.forEach((m) => m.color.setHex(0xf1f5f9));
    } else if (theme === 'daylight') {
      this.garageFloorMat.color.setHex(0xd4d8dd);
      this.garageFloorMat.roughness = 0.36;
      this.garageWallMat.color.setHex(0xb8c8d8);
      this.garageRimMat.color.setHex(0x0284c7);
      this.garageKeyLight.color.setHex(0xffffff);
      this.garageKeyLight.intensity = 160;
      this.garageCoolLight.color.setHex(0xdbeafe);
      this.garageCoolLight.intensity = 120;
      this.garageStripMats.forEach((m) => m.color.setHex(0xffffff));
    } else if (theme === 'neon') {
      this.garageFloorMat.color.setHex(0x2a2f3d);
      this.garageFloorMat.roughness = 0.14;
      this.garageWallMat.color.setHex(0x090b16);
      this.garageRimMat.color.setHex(0x06b6d4);
      this.garageKeyLight.color.setHex(0x38bdf8);
      this.garageKeyLight.intensity = 125;
      this.garageCoolLight.color.setHex(0xf43f5e);
      this.garageCoolLight.intensity = 95;
      this.garageStripMats.forEach((m, idx) => m.color.setHex(idx % 2 === 0 ? 0x06b6d4 : 0xf43f5e));
    } else {
      // Clean white photography cyclorama
      this.garageFloorMat.color.setHex(0xefefef);
      this.garageFloorMat.roughness = 0.55;
      this.garageWallMat.color.setHex(0xe5e7eb);
      this.garageRimMat.color.setHex(0x18181b);
      this.garageKeyLight.color.setHex(0xffffff);
      this.garageKeyLight.intensity = 175;
      this.garageCoolLight.color.setHex(0xf8fafc);
      this.garageCoolLight.intensity = 135;
      this.garageStripMats.forEach((m) => m.color.setHex(0xffffff));
    }
  }

  public toggleGarageLights(): boolean {
    this.garageLightsOn = !this.garageLightsOn;
    return this.garageLightsOn;
  }

  public toggleGarageBrakes(): boolean {
    this.garageBrakesOn = !this.garageBrakesOn;
    return this.garageBrakesOn;
  }

  public toggleGarageSpin(): boolean {
    this.garageSpin = !this.garageSpin;
    return this.garageSpin;
  }

  public revGarageEngine(): void {
    this.audio.unlock();
    this.garageRevBoost = 1.0;
    this.audio.playBlowOff(0.75);
  }

  public addGarageOrbit(dx: number, dy: number): void {
    this.cameraMgr.addGarageOrbitDelta(dx, dy);
  }

  public addDrivingOrbit(dx: number, dy: number): void {
    this.cameraMgr.addDrivingOrbitDelta(dx, dy);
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
      detailMaps: {
        tireTreadMap: this.textures.tireTreadMap,
        tireTreadBump: this.textures.tireTreadBump,
        carbonFiberMap: this.textures.carbonFiberMap,
        carbonFiberBump: this.textures.carbonFiberBump,
        brakeRotorMap: this.textures.brakeRotorMap,
        lightGlowSprite: this.textures.lightGlowSprite,
        metallicFlakeBump: this.textures.metallicFlakeBump,
        hexGrilleMap: this.textures.hexGrilleMap,
        hexGrilleBump: this.textures.hexGrilleBump,
        headlightLensMap: this.textures.headlightLensMap,
        taillightLensMap: this.textures.taillightLensMap,
      },
    });
    const y = this.world.terrain.getHeightAt(x, z);
    this.playerBody = new VehiclePhysicsBody(eff, x, y, z, yaw);
    this.playerMesh.root.position.set(x, y, z);
    this.playerMesh.root.rotation.y = yaw;
    this.scene.add(this.playerMesh.root);
    this.audio.setEngineProfile(baseSpec.designId, baseSpec.soundType);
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
      isPlayer: true,
      castShadow: !this.apexRenderer.isSoftwareGl,
      detailMaps: {
        tireTreadMap: this.textures.tireTreadMap,
        tireTreadBump: this.textures.tireTreadBump,
        carbonFiberMap: this.textures.carbonFiberMap,
        carbonFiberBump: this.textures.carbonFiberBump,
        brakeRotorMap: this.textures.brakeRotorMap,
        lightGlowSprite: this.textures.lightGlowSprite,
        metallicFlakeBump: this.textures.metallicFlakeBump,
        hexGrilleMap: this.textures.hexGrilleMap,
        hexGrilleBump: this.textures.hexGrilleBump,
        headlightLensMap: this.textures.headlightLensMap,
        taillightLensMap: this.textures.taillightLensMap,
      },
    });
    if (this.garageMesh.headlightSpot) {
      this.garageMesh.headlightSpot.visible = false;
    }
    this.garageMesh.root.position.set(0, 0, 0);
    this.garageStageGroup.add(this.garageMesh.root);
    this.audio.setEngineProfile(baseSpec.designId, baseSpec.soundType);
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
      unlockedParts: {
        ...(this.profile.unlockedParts || {}),
        [vehicleId]: { spoilers: [0], bodyKits: [0], rimStyles: [0] },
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

    // Charge for cosmetic unlock changes only once per vehicle
    if (this.profile.ownedVehicles.includes(vehicleId)) {
      const existingParts = this.profile.unlockedParts?.[vehicleId] || {
        spoilers: [0, existing.spoilerStyle],
        bodyKits: [0, existing.bodyKit],
        rimStyles: [0, existing.rimStyle],
      };
      const nextSpoilers = new Set<number>([0, ...existingParts.spoilers]);
      const nextBodyKits = new Set<number>([0, ...existingParts.bodyKits]);
      const nextRimStyles = new Set<number>([0, ...existingParts.rimStyles]);

      let cost = 0;
      if (
        partial.spoilerStyle !== undefined &&
        partial.spoilerStyle !== existing.spoilerStyle &&
        !nextSpoilers.has(partial.spoilerStyle)
      ) {
        cost += COSMETIC_PRICES.spoiler[partial.spoilerStyle] || 0;
        nextSpoilers.add(partial.spoilerStyle);
      }
      if (
        partial.bodyKit !== undefined &&
        partial.bodyKit !== existing.bodyKit &&
        !nextBodyKits.has(partial.bodyKit)
      ) {
        cost += COSMETIC_PRICES.bodyKit[partial.bodyKit] || 0;
        nextBodyKits.add(partial.bodyKit);
      }
      if (
        partial.rimStyle !== undefined &&
        partial.rimStyle !== existing.rimStyle &&
        !nextRimStyles.has(partial.rimStyle)
      ) {
        cost += COSMETIC_PRICES.rimStyle[partial.rimStyle] || 0;
        nextRimStyles.add(partial.rimStyle);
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
        unlockedParts: {
          ...(this.profile.unlockedParts || {}),
          [vehicleId]: {
            spoilers: Array.from(nextSpoilers),
            bodyKits: Array.from(nextBodyKits),
            rimStyles: Array.from(nextRimStyles),
          },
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

  public getDeviceCapability(): DeviceCapabilityReport {
    return this.deviceCap;
  }

  public detectAndApplyDeviceQuality(): void {
    this.adaptiveGov.resetCooldown(3.0);
    this.updateSettings({
      quality: this.deviceCap.tier,
      autoQuality: true,
    });
    useApexStore
      .getState()
      .showToast(`Matched device power: ${this.deviceCap.label} quality`);
  }

  public updateSettings(partial: Partial<GameSettings>): void {
    const manualQualityPick =
      partial.quality !== undefined && partial.autoQuality === undefined;
    const merged: GameSettings = {
      ...this.profile.settings,
      ...partial,
      ...(manualQualityPick ? { autoQuality: false } : {}),
      audio: {
        ...this.profile.settings.audio,
        ...(partial.audio || {}),
      },
    };
    if (partial.quality !== undefined || partial.autoQuality !== undefined) {
      this.adaptiveGov.resetCooldown(3.0);
    }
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
    this.cameraMgr.applyQuality(QUALITY_PROFILES[s.quality].farPlane);
    this.loop?.setMaxSteps(s.quality === 'low' ? 3 : MAX_PHYSICS_STEPS);
    this.dayNight.setPreset(s.timeOfDay);
    this.dayNight.dynamicEnabled = s.dynamicTime;
    this.weather.setWeather(s.weather);
    this.cameraMgr.setMode(s.cameraMode);
    this.audio.applySettings(s.audio);
  }

  public async resetSaveData(): Promise<void> {
    const reset = await this.saveManager.resetProfile();
    this.profile = reset.profile;
    this.races.abortRace();
    this.police.clearPursuit();
    this.applyAllSettings(this.profile.settings);
    this.spawnPlayerVehicle(this.profile.activeVehicleId, 0, 18, 0);
    this.rebuildGarageVehicle(this.profile.activeVehicleId);
    useApexStore.getState().setProfile(this.profile);
    useApexStore.getState().showToast(reset.saved ? 'Save data reset' : 'Reset in memory only — storage unavailable, old save may return');
  }

  private commitProfile(): void {
    useApexStore.getState().setProfile({ ...this.profile });
    this.scheduleSave();
  }

  private scheduleSave(): void {
    if (this.saveDebounceTimer !== null) clearTimeout(this.saveDebounceTimer);
    this.saveDebounceTimer = window.setTimeout(() => {
      void this.saveManager.saveProfile(this.profile).then((ok)=>{
        if(!ok && !this.disposed) useApexStore.getState().showToast('Save failed — storage unavailable/full. Progress kept in memory only.');
      });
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

  private awardStunt(label: string, credits: number, xp: number, nitroGain: number): void {
    this.stuntLabel = `${label}  +${credits.toLocaleString()} CR`;
    this.stuntBannerTimer = 1.9;
    const nextXp = this.profile.xp + xp;
    this.profile = {
      ...this.profile,
      credits: this.profile.credits + credits,
      xp: nextXp,
      level: xpToLevel(nextXp),
    };
    this.playerBody.nitro = Math.min(1, this.playerBody.nitro + nitroGain);
    this.commitProfile();
  }

  private triggerTakedown(
    label: string,
    x: number,
    y: number,
    z: number,
    hitBody?: VehiclePhysicsBody | null
  ): void {
    if (this.playerBody.takedownCooldown > 0) return;
    this.playerBody.takedownCooldown = 2.0;
    this.takedownCount += 1;
    this.takedownLabel = `${label}  +1,500 CR`;
    this.takedownBannerTimer = 2.2;

    const nextXp = this.profile.xp + 120;
    this.profile = {
      ...this.profile,
      credits: this.profile.credits + 1500,
      xp: nextXp,
      level: xpToLevel(nextXp),
    };
    this.playerBody.nitro = 1.0;
    this.commitProfile();

    this.particles.spawnExplosion(x, y + 0.75, z);
    this.cameraMgr.addImpactShake(0.38);
    this.audio.playCollision(16);
    this.audio.playCheckpoint(true);

    if (hitBody) {
      const dx = hitBody.x - this.playerBody.x;
      const dz = hitBody.z - this.playerBody.z;
      const len = Math.max(0.5, Math.hypot(dx, dz));
      hitBody.vx += (dx / len) * 14;
      hitBody.vz += (dz / len) * 14;
      hitBody.angularVelY += (Math.random() > 0.5 ? 1 : -1) * 5.2;
      hitBody.vy = Math.max(hitBody.vy, 3.2);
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
      const blocking = this.races.isCountdownBlocking();
      const input = blocking
        ? { ...emptyVehicleInput(), throttle: rawInput.throttle }
        : rawInput;

      // Track countdown launch RPM sweet-spot (0.58..0.92 of rev range -> Perfect Launch burst on GO!)
      const rpmNorm =
        (this.playerBody.rpm - this.playerBody.spec.idleRpm) /
        Math.max(1000, this.playerBody.spec.maxRpm - this.playerBody.spec.idleRpm);
      if (blocking) {
        this.wasCountdownBlocking = true;
        this.launchRpmNorm = Math.max(0, Math.min(1, rpmNorm));
      } else if (this.wasCountdownBlocking) {
        this.wasCountdownBlocking = false;
        if (this.launchRpmNorm >= 0.52 && this.launchRpmNorm <= 0.94 && rawInput.throttle > 0.25) {
          this.playerBody.launchBoostTimer = 1.65;
          this.awardStunt('PERFECT LAUNCH!', 300, 40, 0.3);
          this.cameraMgr.addImpactShake(0.24);
          this.audio.playBlowOff(1.0);
        }
        this.launchRpmNorm = 0;
      }

      // Slipstream / drafting detection behind race opponents
      let slipstreaming = false;
      if (this.races.active && !blocking && this.playerBody.speedKmh >= 95 && this.races.opponents.length > 0) {
        const fwdX = Math.sin(this.playerBody.yaw);
        const fwdZ = Math.cos(this.playerBody.yaw);
        const rightX = fwdZ;
        const rightZ = -fwdX;
        for (let i = 0; i < this.races.opponents.length; i++) {
          const op = this.races.opponents[i].body;
          const dx = op.x - this.playerBody.x;
          const dz = op.z - this.playerBody.z;
          const ahead = dx * fwdX + dz * fwdZ;
          const lateral = Math.abs(dx * rightX + dz * rightZ);
          if (ahead > 4.2 && ahead < 26 && lateral < 2.8) {
            slipstreaming = true;
            break;
          }
        }
      }
      this.playerBody.slipstreamActive = slipstreaming;
      if (slipstreaming) {
        this.playerBody.nitro = Math.min(1, this.playerBody.nitro + dt * 0.08);
      }

      const stepRes = this.physics.stepVehicle(
        this.playerBody,
        dt,
        input,
        settings.handling,
        weatherCfg.gripMultiplier,
        settings.manualTransmission,
        blocking
      );

      if (this.takedownBannerTimer > 0) {
        this.takedownBannerTimer = Math.max(0, this.takedownBannerTimer - dt);
      }
      if (this.stuntBannerTimer > 0) {
        this.stuntBannerTimer = Math.max(0, this.stuntBannerTimer - dt);
      }

      // Track airborne stunt time & reward clean jumps
      if (this.playerBody.airborne && !blocking) {
        this.airTimeSec += dt;
      } else if (this.airTimeSec > 0) {
        if (this.airTimeSec >= 0.45) {
          const airCr = Math.min(1500, Math.round(this.airTimeSec * 240));
          this.awardStunt(`AIR TIME ${this.airTimeSec.toFixed(1)}s`, airCr, Math.round(airCr * 0.12), 0.22);
          this.cameraMgr.addImpactShake(Math.min(0.32, 0.1 + this.airTimeSec * 0.12));
        }
        this.airTimeSec = 0;
      }

      // Free-roam & race Drift Combo Multiplier (x1..x5)
      if (!blocking && this.playerBody.isDrifting && this.playerBody.speedKmh > 38) {
        this.driftGraceTimer = 1.05;
        this.liveDriftPoints += this.playerBody.driftAngleDeg * this.playerBody.speedKmh * dt * 0.14;
        this.driftCombo = Math.min(5, 1 + Math.floor(this.liveDriftPoints / 340));
      } else if (this.driftGraceTimer > 0) {
        this.driftGraceTimer = Math.max(0, this.driftGraceTimer - dt);
        if (this.driftGraceTimer === 0 && this.liveDriftPoints >= 90) {
          const totalPts = Math.round(this.liveDriftPoints);
          const cr = Math.min(2000, Math.round(totalPts * 0.42 * this.driftCombo));
          this.awardStunt(
            `DRIFT x${this.driftCombo} (${totalPts})`,
            cr,
            Math.round(cr * 0.1),
            Math.min(0.45, 0.08 * this.driftCombo)
          );
          this.profile = {
            ...this.profile,
            totalDriftScore: this.profile.totalDriftScore + totalPts,
          };
          this.commitProfile();
          this.liveDriftPoints = 0;
          this.driftCombo = 1;
        }
      } else {
        this.liveDriftPoints = 0;
        this.driftCombo = 1;
      }

      if (stepRes.hitBoostPad) {
        this.particles.spawnBurst(
          this.playerBody.x,
          this.playerBody.y + 0.4,
          this.playerBody.z,
          16,
          0.18,
          0.88,
          1.0,
          11
        );
        this.cameraMgr.addImpactShake(0.18);
        this.audio.playCheckpoint(false);
        useApexStore.getState().showToast('BOOST PAD — NITRO FULL!');
      }

      if (this.playerBody.justLanded) {
        this.particles.spawnBurst(
          this.playerBody.x,
          this.playerBody.y + 0.2,
          this.playerBody.z,
          14,
          1.0,
          0.74,
          0.25,
          9
        );
        this.cameraMgr.addImpactShake(0.16);
        this.audio.playCollision(6);
      }

      if (stepRes.hitStatic && stepRes.impactIntensity > 1.4) {
        this.playerMesh.damage.applyImpact(
          this.playerBody.lastImpactLocalX,
          this.playerBody.lastImpactLocalZ,
          stepRes.impactIntensity
        );
        this.cameraMgr.addImpactShake(Math.min(0.35, stepRes.impactIntensity * 0.024));
        this.audio.playCollision(stepRes.impactIntensity);
        if (stepRes.impactIntensity > 4.0) {
          this.particles.spawnBurst(
            this.playerBody.x + Math.sin(this.playerBody.yaw) * 1.4,
            this.playerBody.y + 0.55,
            this.playerBody.z + Math.cos(this.playerBody.yaw) * 1.4,
            10,
            1.0,
            0.68,
            0.18,
            10
          );
        }
      }

      if (this.playerBody.justShifted) {
        this.audio.playShift();
      }

      // Accumulate total distance driven (reversing still adds driven distance)
      this.profile.totalDistanceKm += (Math.abs(this.playerBody.forwardSpeed) * dt) / 1000;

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
        this.cameraMgr.addImpactShake(Math.min(0.35, raceStep.maxImpact * 0.025));
        this.audio.playCollision(raceStep.maxImpact);
        const tkThreshold = this.playerBody.nitroActive ? 5.5 : 8.5;
        if (raceStep.hitBody && raceStep.maxImpact >= tkThreshold) {
          this.triggerTakedown(
            'RIVAL TAKEDOWN!',
            raceStep.hitBody.x,
            raceStep.hitBody.y,
            raceStep.hitBody.z,
            raceStep.hitBody
          );
        }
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

      // Traffic AI + High-speed Near Miss detection
      const trafficRes = this.traffic.update(
        dt,
        this.playerBody,
        this.physics,
        timeCfg.nightFactor,
        !this.races.active || this.races.currentEvent?.type !== 'drag'
      );
      if (trafficRes.maxImpact > 1.5) {
        this.playerMesh.damage.applyImpact(0, 0.8, trafficRes.maxImpact);
        this.cameraMgr.addImpactShake(Math.min(0.38, trafficRes.maxImpact * 0.028));
        this.audio.playCollision(trafficRes.maxImpact);
        const tkThreshold = this.playerBody.nitroActive ? 5.5 : 8.5;
        if (trafficRes.hitVehicle && trafficRes.maxImpact >= tkThreshold) {
          const tv = trafficRes.hitVehicle;
          this.triggerTakedown('TRAFFIC WRECK!', tv.body.x, tv.body.y, tv.body.z);
          tv.t = Math.max(0.05, Math.min(0.95, tv.t + (tv.forward ? -0.06 : 0.06)));
        }
      } else if (
        !blocking &&
        this.playerBody.speedKmh >= 92 &&
        trafficRes.maxImpact === 0 &&
        (!this.races.active || this.races.currentEvent?.type !== 'drag')
      ) {
        const nowSec = performance.now() * 0.001;
        for (let i = 0; i < this.traffic.vehicles.length; i++) {
          const tv = this.traffic.vehicles[i];
          const dx = tv.body.x - this.playerBody.x;
          const dz = tv.body.z - this.playerBody.z;
          const dSq = dx * dx + dz * dz;
          const minPass = this.playerBody.getBoundingRadius() + tv.body.getBoundingRadius() + 2.15;
          if (dSq < minPass * minPass && Math.abs(tv.body.y - this.playerBody.y) < 2.2) {
            const last = this.nearMissCooldowns.get(tv) ?? -10;
            if (nowSec - last > 3.5) {
              this.nearMissCooldowns.set(tv, nowSec);
              this.awardStunt('NEAR MISS!', 150, 20, 0.14);
              this.audio.playCheckpoint(false);
              break;
            }
          }
        }
      }

      // Police AI
      const policeRes = this.police.update(
        dt,
        this.playerBody,
        this.physics,
        timeCfg.nightFactor,
        false,
        !this.races.active // police only in free roam, never interfere with races
      );
      if (policeRes.maxImpact > 1.5) {
        this.cameraMgr.addImpactShake(Math.min(0.38, policeRes.maxImpact * 0.028));
        this.audio.playCollision(policeRes.maxImpact);
        const tkThreshold = this.playerBody.nitroActive ? 5.5 : 8.5;
        if (policeRes.hitBody && policeRes.maxImpact >= tkThreshold) {
          this.triggerTakedown(
            'COP TAKEDOWN!',
            policeRes.hitBody.x,
            policeRes.hitBody.y,
            policeRes.hitBody.z,
            policeRes.hitBody
          );
        }
      }

      // Cross-group AI collisions (opponents ↔ traffic, police ↔ traffic, opponents ↔ police)
      const trafficVisible = !this.races.active || this.races.currentEvent?.type !== 'drag';
      const activePolice = this.police.getActiveBodies();
      if (trafficVisible && this.races.opponents.length > 0) {
        for (let i = 0; i < this.races.opponents.length; i++) {
          for (let j = 0; j < this.traffic.vehicles.length; j++) {
            this.physics.resolveVehiclePair(this.races.opponents[i].body, this.traffic.vehicles[j].body);
          }
        }
      }
      if (activePolice.length > 0) {
        if (trafficVisible) {
          for (let i = 0; i < activePolice.length; i++) {
            for (let j = 0; j < this.traffic.vehicles.length; j++) {
              this.physics.resolveVehiclePair(activePolice[i], this.traffic.vehicles[j].body);
            }
          }
        }
        for (let i = 0; i < activePolice.length; i++) {
          for (let j = 0; j < this.races.opponents.length; j++) {
            this.physics.resolveVehiclePair(activePolice[i], this.races.opponents[j].body);
          }
        }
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

      // Tire smoke, wet spray & drift friction sparks
      this.smokeTimer += dt;
      if (
        this.smokeTimer > 0.04 &&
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
            (Math.random() - 0.5) * 1.8,
            0.9 + Math.random() * 1.1,
            (Math.random() - 0.5) * 1.8,
            isSpray
          );
          if (this.playerBody.isDrifting && this.playerBody.driftAngleDeg > 20 && Math.random() < 0.55) {
            this.particles.spawnSpark(
              wx,
              this.playerBody.y + 0.14,
              wz,
              -Math.sin(this.playerBody.yaw) * 4 + (Math.random() - 0.5) * 3,
              1.6 + Math.random() * 2.2,
              -Math.cos(this.playerBody.yaw) * 4 + (Math.random() - 0.5) * 3,
              1.0,
              0.68,
              0.18,
              0.24 + Math.random() * 0.15
            );
          }
        }
      }

      // Nitro exhaust ember trail
      this.emberTimer += dt;
      if (this.playerBody.nitroActive && this.emberTimer > 0.028) {
        this.emberTimer = 0;
        const backX = -Math.sin(this.playerBody.yaw);
        const backZ = -Math.cos(this.playerBody.yaw);
        const rightX = Math.cos(this.playerBody.yaw);
        const rightZ = -Math.sin(this.playerBody.yaw);
        for (const side of [-0.52, 0.52]) {
          const ex = this.playerBody.x + backX * 2.25 + rightX * side;
          const ez = this.playerBody.z + backZ * 2.25 + rightZ * side;
          const isCyan = Math.random() > 0.35;
          this.particles.spawnSpark(
            ex,
            this.playerBody.y + 0.42,
            ez,
            backX * (10 + Math.random() * 6) + (Math.random() - 0.5) * 1.4,
            0.3 + Math.random() * 1.0,
            backZ * (10 + Math.random() * 6) + (Math.random() - 0.5) * 1.4,
            isCyan ? 0.25 : 1.0,
            isCyan ? 0.85 : 0.65,
            isCyan ? 1.0 : 0.2,
            0.2 + Math.random() * 0.12
          );
        }
      }

      // Audio synthesis update
      const roadQ = this.world.roads.queryClosestRoad(this.playerBody.x, this.playerBody.z);
      this.audio.update(
        this.playerBody.rpm,
        this.playerBody.spec.maxRpm,
        this.playerBody.throttleApplied,
        this.playerBody.tireSlip,
        this.playerBody.speedKmh,
        weatherCfg.rainIntensity,
        true,
        {
          offRoad: roadQ.edgeDist > 2.6,
          onDirt: roadQ.surface === 'dirt',
          insideCabin: this.cameraMgr.isInteriorMode(),
          nitroActive: this.playerBody.nitroActive,
        }
      );
    } else if ((this.currentScreen === 'garage' || this.currentScreen === 'collection') && this.garageRevBoost > 0.02) {
      const showcaseSpec = getVehicleSpec(this.garageShowcaseId);
      const revRpm = showcaseSpec.idleRpm + this.garageRevBoost * (showcaseSpec.maxRpm - showcaseSpec.idleRpm) * 0.88;
      this.audio.update(revRpm, showcaseSpec.maxRpm, this.garageRevBoost, 0, 0, 0, true, {
        garageMode: true,
        insideCabin: this.cameraMgr.garagePreset === 'interior',
      });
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

    this.playerMesh.setInteriorCameraActive(!inGarageView && this.cameraMgr.isInteriorMode());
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
      b.suspCompressions,
      false,
      b.rpm,
      b.spec.maxRpm,
      b.speedKmh,
      b.gear,
      b.nitroActive
    );

    // Update world streaming & atmosphere
    this._followPos.set(ix, iy, iz);
    this._interpPose.x = ix;
    this._interpPose.y = iy;
    this._interpPose.z = iz;
    this._interpPose.yaw = iyaw;
    if (inGarageView) {
      if (this.garageRevBoost > 0) {
        this.garageRevBoost = Math.max(0, this.garageRevBoost - frameDt * 0.85);
      }
      const showcaseSpec = getVehicleSpec(this.garageShowcaseId);
      const revRpm = showcaseSpec.idleRpm + this.garageRevBoost * (showcaseSpec.maxRpm - showcaseSpec.idleRpm) * 0.88;
      this.lighting.updateAtmosphere(timeCfg, weatherCfg, this.apexRenderer.renderer, GARAGE_STAGE_POS);
      const isIntPreset = this.cameraMgr.garagePreset === 'interior';
      this.garageMesh?.setInteriorCameraActive(isIntPreset);
      const garageRideHeight = this.garageMesh?.getCustomization().rideHeight || 0;
      this.cameraMgr.updateShowcase(
        GARAGE_STAGE_POS,
        frameDt,
        !isIntPreset && (this.currentScreen === 'collection' || (this.garageSpin && this.cameraMgr.garagePreset === 'overview')),
        7.0,
        this.garageMesh?.interior ?? null,
        isIntPreset,
        this.garageMesh?.root.rotation.y || 0,
        garageRideHeight
      );
      this.garageMesh?.updateVisuals(
        frameDt,
        this.garageRevBoost > 0.1 ? 0 : 0.22,
        0,
        this.garageBrakesOn,
        this.garageLightsOn ? 0.95 : 0.08,
        0,
        0,
        [0, 0, 0, 0],
        false,
        revRpm,
        showcaseSpec.maxRpm,
        0,
        this.garageRevBoost > 0.1 ? 1 : 0,
        this.garageRevBoost > 0.35
      );
    } else {
      this.world.updateStreaming(ix, iz);
      const { sunDirection } = this.lighting.updateAtmosphere(
        timeCfg,
        weatherCfg,
        this.apexRenderer.renderer,
        this._followPos
      );
      this.sky.update(this._followPos, timeCfg, weatherCfg, sunDirection, this.scene, frameDt);
      this.world.updateVisuals(frameDt, timeCfg.nightFactor, weatherCfg.roadWetness);
      this.particles.update(frameDt, this._followPos, weatherCfg.rainIntensity);

      if (this.currentScreen === 'menu' || this.currentScreen === 'races' || this.currentScreen === 'credits') {
        this.cameraMgr.updateShowcase(this._followPos, frameDt, true, 8.2);
      } else {
        const rideHeight = this.playerMesh.getCustomization().rideHeight || 0;
        this.cameraMgr.updateDriving(
          this.playerBody,
          this.collisions,
          this.playerMesh.interior,
          frameDt,
          rideHeight,
          (gx, gz) => this.world.terrain.getHeightAt(gx, gz),
          this._interpPose
        );
        // Final safety net: if chase camera ever gets separated from the rendered car, snap immediately!
        if (
          (this.cameraMgr.mode === 'chase' || this.cameraMgr.mode === 'closeChase') &&
          this.cameraMgr.camera.position.distanceTo(this._followPos) > 16
        ) {
          this.cameraMgr.snapToVehicle(this.playerBody, this._interpPose);
        }
      }
    }

    this.apexRenderer.render(this.scene, this.cameraMgr.camera);
    this.perf.tickFrame(frameDt, this.apexRenderer.getRenderInfo());

    // Automatic runtime quality tuning during active driving (only when enabled)
    if (this.currentScreen !== 'loading' && this.profile.settings.autoQuality !== false) {
      const nextQuality = this.adaptiveGov.tick(frameDt, this.profile.settings.quality, true);
      if (nextQuality && nextQuality !== this.profile.settings.quality) {
        const label = nextQuality === 'high' ? 'High' : nextQuality === 'medium' ? 'Medium' : 'Low';
        const merged: GameSettings = { ...this.profile.settings, quality: nextQuality };
        this.profile = { ...this.profile, settings: merged };
        this.applyAllSettings(merged);
        useApexStore.getState().updateSettingsLocal(merged);
        useApexStore.getState().showToast(`Auto-tuned quality to ${label} for smoother play`);
      }
    }

    // Push throttled HUD snapshot to React (~12Hz prevents React re-render lag during fast driving)
    this.hudTimer += frameDt;
    if (this.hudTimer >= 0.085) {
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
        nitro: b.nitro,
        nitroActive: b.nitroActive,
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
        frameTimeMs: Math.round(this.perf.frameTimeMs * 10) / 10,
        drawCalls: this.perf.drawCalls,
        triangles: this.perf.triangles,
        geometries: this.perf.geometries,
        textures: this.perf.textures,
        jsHeapMb: this.perf.jsHeapMb,
        physicsMs: this.perf.physicsTimeMs,
        audioUnlocked: this.audio.unlocked,
        takedownLabel: this.takedownBannerTimer > 0 ? this.takedownLabel : null,
        takedownCount: this.takedownCount,
        driftCombo: this.driftCombo,
        liveDriftPoints: Math.round(this.liveDriftPoints),
        slipstreamActive: b.slipstreamActive,
        airTimeSec: Math.round(this.airTimeSec * 10) / 10,
        stuntLabel: this.stuntBannerTimer > 0 ? this.stuntLabel : null,
        launchReadyPct: this.races.isCountdownBlocking() ? this.launchRpmNorm : 0,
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
    if (this.disposed) return;
    this.disposed = true;
    if (this.saveDebounceTimer !== null) { clearTimeout(this.saveDebounceTimer); this.saveDebounceTimer = null; }
    this.loop.stop();
    this.playerMesh?.dispose();
    this.garageMesh?.dispose();
    this.garageStageGroup.traverse((o)=>{ const m=o as THREE.Mesh; m.geometry?.dispose?.(); const mat=m.material as THREE.Material|THREE.Material[]|undefined; (Array.isArray(mat)?mat:mat?[mat]:[]).forEach((x)=>x.dispose()); });
    this.scene.remove(this.garageStageGroup);
    window.removeEventListener('resize', this.handleResize);
    window.removeEventListener('keydown', this.handleGlobalKey);
    this.input.dispose();
    this.traffic.dispose();
    this.police.dispose();
    this.races.dispose();
    this.world.dispose();
    this.particles.dispose();
    this.sky.dispose();
    this.lighting.dispose();
    this.textures.dispose();
    this.audio.dispose();
    this.apexRenderer.dispose();
  }
}
