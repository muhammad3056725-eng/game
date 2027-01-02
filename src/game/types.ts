export type ScreenMode =
  | 'loading'
  | 'menu'
  | 'playing'
  | 'paused'
  | 'garage'
  | 'collection'
  | 'races'
  | 'results'
  | 'settings'
  | 'credits';

export type CameraMode =
  | 'chase'
  | 'closeChase'
  | 'hood'
  | 'bumper'
  | 'cockpit'
  | 'dash'
  | 'orbit'
  | 'cinematic';

export type GarageCameraPreset = 'overview' | 'front' | 'rear' | 'wheels' | 'interior';
export type GarageTheme = 'studio' | 'daylight' | 'neon' | 'cyclorama';

export type HandlingMode = 'arcade' | 'sport' | 'simulation';

export type QualityProfile = 'high' | 'medium' | 'low';

export type TimeOfDayPreset =
  | 'morning'
  | 'afternoon'
  | 'goldenHour'
  | 'sunset'
  | 'night';

export type WeatherType = 'clear' | 'cloudy' | 'rain' | 'heavyRain' | 'fog';

export type MapId = 'passo-sera' | 'sunscorch-canyon' | 'apex-bay';

export type RegionId =
  | 'downtown'
  | 'industrial'
  | 'coastal'
  | 'mountain'
  | 'countryside'
  | 'futuristic'
  | 'desert';

export type VehicleCategory =
  | 'Sports'
  | 'Supercar'
  | 'Hypercar'
  | 'Muscle'
  | 'Japanese'
  | 'European'
  | 'Rally';

export type PaintFinish = 'metallic' | 'matte' | 'gloss' | 'satin' | 'pearl';

export type RaceType =
  | 'sprint'
  | 'circuit'
  | 'checkpoint'
  | 'timeTrial'
  | 'drift'
  | 'drag';

export type AIPersonality =
  | 'aggressive'
  | 'defensive'
  | 'technical'
  | 'balanced';

export interface UpgradeLevels {
  engine: number; // 0..3
  suspension: number; // 0..3
  brakes: number; // 0..3
  tires: number; // 0..3
  transmission: number; // 0..3
}

export interface VehicleCustomization {
  paintColor: string;
  paintFinish: PaintFinish;
  stripeColor: string | null;
  caliperColor: string;
  rimStyle: number; // 0..3
  rimColor: string;
  spoilerStyle: number; // 0..3 (0 = stock/none)
  bodyKit: number; // 0..2 (0 = stock, 1 = street, 2 = aero)
  exhaustStyle: number; // 0..2 (0 = dual, 1 = quad, 2 = center ti)
  windowTint: number; // 0..0.9
  interiorColor: string;
  interiorAccent: string;
  rideHeight: number; // -0.06..0.06 meters
  camberDeg: number; // 0..8 degrees
  upgrades: UpgradeLevels;
}

export interface DamageState {
  frontBumper: number; // 0..1
  rearBumper: number;
  doors: number;
  hood: number;
  trunk: number;
  headlights: number;
  windows: number;
}

export interface AudioSettings {
  master: number;
  engine: number;
  effects: number;
  music: number;
  environment: number;
}

export interface GameSettings {
  selectedMapId?: MapId;
  quality: QualityProfile;
  autoQuality?: boolean;
  handling: HandlingMode;
  timeOfDay: TimeOfDayPreset;
  dynamicTime: boolean;
  weather: WeatherType;
  units: 'kmh' | 'mph';
  manualTransmission: boolean;
  touchSensitivity: number; // 0.5..1.5
  showTouchControls: 'auto' | 'on' | 'off';
  cameraMode: CameraMode;
  audio: AudioSettings;
}

export interface ComputedStats {
  topSpeedKmh: number;
  acceleration: number; // 0..100
  handling: number; // 0..100
  braking: number; // 0..100
  powerHp: number;
  weightKg: number;
}

export interface MinimapEntity {
  x: number;
  z: number;
  yaw: number;
  kind: 'player' | 'opponent' | 'traffic' | 'police' | 'checkpoint' | 'event' | 'garage';
  color?: string;
}

export interface RaceHUDState {
  active: boolean;
  eventId: string;
  eventName: string;
  raceType: RaceType;
  countdown: number; // 3, 2, 1, 0 (GO), -1 (racing)
  position: number;
  totalRacers: number;
  lap: number;
  totalLaps: number;
  checkpointIndex: number;
  totalCheckpoints: number;
  elapsedMs: number;
  driftScore: number;
  currentDrift: number;
  nextCheckpointDist: number;
  wrongWay: boolean;
}

export interface PursuitHUDState {
  active: boolean;
  heatLevel: number; // 0..4
  evading: boolean;
  evadeProgress: number; // 0..1
  unitsInRange: number;
}

export interface RaceResultEntry {
  name: string;
  vehicleName: string;
  timeMs: number;
  position: number;
  isPlayer: boolean;
  personality?: AIPersonality;
}

export interface RaceResultSummary {
  eventId: string;
  eventName: string;
  raceType: RaceType;
  playerPosition: number;
  totalRacers: number;
  timeMs: number;
  driftScore: number;
  creditsEarned: number;
  xpEarned: number;
  newRecord: boolean;
  standings: RaceResultEntry[];
}

export interface NearbyPrompt {
  kind: 'race' | 'garage';
  id: string;
  title: string;
  subtitle: string;
}

export interface HUDSnapshot {
  speedKmh: number;
  rpm: number;
  maxRpm: number;
  gear: number; // -1 = R, 0 = N, 1..7
  throttle: number;
  brake: number;
  handbrake: boolean;
  nitro: number;
  nitroActive: boolean;
  driftAngleDeg: number;
  region: RegionId;
  regionLabel: string;
  timeLabel: string;
  damageAverage: number;
  cameraMode: CameraMode;
  race: RaceHUDState;
  pursuit: PursuitHUDState;
  nearbyPrompt: NearbyPrompt | null;
  playerX: number;
  playerZ: number;
  playerYaw: number;
  minimapEntities: MinimapEntity[];
  fps: number;
  frameTimeMs: number;
  drawCalls: number;
  triangles: number;
  geometries: number;
  textures: number;
  jsHeapMb: number | null;
  physicsMs: number;
  audioUnlocked: boolean;
  takedownLabel: string | null;
  takedownCount: number;
  driftCombo: number;
  liveDriftPoints: number;
  slipstreamActive: boolean;
  airTimeSec: number;
  stuntLabel: string | null;
  launchReadyPct: number;
}

export interface UnlockedVehicleParts {
  spoilers: number[];
  bodyKits: number[];
  rimStyles: number[];
}

export interface PlayerProfile {
  version: number;
  credits: number;
  xp: number;
  level: number;
  activeVehicleId: string;
  ownedVehicles: string[];
  customizations: Record<string, VehicleCustomization>;
  unlockedParts?: Record<string, UnlockedVehicleParts>;
  completedRaces: Record<string, { bestTimeMs: number; bestPosition: number; wins: number }>;
  bestDriftScores: Record<string, number>;
  discoveredRegions: RegionId[];
  /** Apex shard ids collected (see features/ProgressionExtras COLLECTIBLES). */
  collectibles?: string[];
  /** Achievement ids unlocked (see features/ProgressionExtras ACHIEVEMENTS). */
  achievements?: string[];
  /** dateKey (YYYY-MM-DD) of the last claimed daily challenge. */
  dailyClaimed?: string;
  totalDistanceKm: number;
  totalDriftScore: number;
  settings: GameSettings;
}
