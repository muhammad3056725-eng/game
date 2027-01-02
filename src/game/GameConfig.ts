import { HandlingMode, MapId, QualityProfile, RegionId, TimeOfDayPreset, WeatherType } from './types';

export interface QualityConfig {
  pixelRatioCap: number;
  shadowsEnabled: boolean;
  shadowMapSize: number;
  trafficCount: number;
  viewDistanceChunks: number;
  rainCount: number;
  smokePoolSize: number;
  antialias: boolean;
  envMapIntensity: number;
  lodDistance: number;
  anisotropy: number;
  farPlane: number;
}

export const QUALITY_PROFILES: Record<QualityProfile, QualityConfig> = {
  high: {
    pixelRatioCap: 1.25,
    shadowsEnabled: true,
    shadowMapSize: 1024,
    trafficCount: 12,
    viewDistanceChunks: 3,
    rainCount: 700,
    smokePoolSize: 56,
    antialias: true,
    envMapIntensity: 1.0,
    lodDistance: 480,
    anisotropy: 4,
    farPlane: 2600,
  },
  medium: {
    pixelRatioCap: 0.85,
    shadowsEnabled: true,
    shadowMapSize: 512,
    trafficCount: 6,
    viewDistanceChunks: 2,
    rainCount: 300,
    smokePoolSize: 32,
    antialias: false,
    envMapIntensity: 0.85,
    lodDistance: 320,
    anisotropy: 2,
    farPlane: 1400,
  },
  low: {
    // True low-end mode: sub-native resolution, 3x3 chunks, no shadows,
    // minimal traffic/particles. Auto-governor lands here within ~2s of lag.
    pixelRatioCap: 0.65,
    shadowsEnabled: false,
    shadowMapSize: 256,
    trafficCount: 3,
    viewDistanceChunks: 1,
    rainCount: 100,
    smokePoolSize: 16,
    antialias: false,
    envMapIntensity: 0.6,
    lodDistance: 220,
    anisotropy: 1,
    farPlane: 900,
  },
};

export interface HandlingAssistConfig {
  label: string;
  description: string;
  gripMultiplier: number;
  lateralAssist: number;
  driftAssist: number;
  throttleRamp: number;
  brakeAssist: number;
  steeringSpeed: number;
  stabilityControl: number;
}

export const HANDLING_PRESETS: Record<HandlingMode, HandlingAssistConfig> = {
  arcade: {
    label: 'Arcade',
    description: 'High grip, forgiving drifts, responsive steering.',
    gripMultiplier: 1.24,
    lateralAssist: 0.65,
    driftAssist: 0.55,
    throttleRamp: 6.5,
    brakeAssist: 0.85,
    steeringSpeed: 5.5,
    stabilityControl: 0.78,
  },
  sport: {
    label: 'Sport',
    description: 'Balanced traction with controlled tail-out drifts.',
    gripMultiplier: 1.04,
    lateralAssist: 0.35,
    driftAssist: 0.25,
    throttleRamp: 4.8,
    brakeAssist: 0.5,
    steeringSpeed: 4.2,
    stabilityControl: 0.42,
  },
  simulation: {
    label: 'Simulation',
    description: 'Minimal assists. Sensitive throttle, weight, and braking.',
    gripMultiplier: 0.9,
    lateralAssist: 0.08,
    driftAssist: 0.0,
    throttleRamp: 3.4,
    brakeAssist: 0.1,
    steeringSpeed: 3.2,
    stabilityControl: 0.1,
  },
};

export interface TimeOfDayConfig {
  label: string;
  hour: number;
  sunElevation: number; // radians
  sunAzimuth: number;
  sunColor: number;
  sunIntensity: number;
  hemiSky: number;
  hemiGround: number;
  hemiIntensity: number;
  skyTop: number;
  skyHorizon: number;
  fogColor: number;
  fogDensity: number;
  exposure: number;
  nightFactor: number; // 0 = day, 1 = night
}

export const TIME_OF_DAY_PRESETS: Record<TimeOfDayPreset, TimeOfDayConfig> = {
  morning: {
    label: 'Morning',
    hour: 7.5,
    sunElevation: 0.36,
    sunAzimuth: 0.9,
    sunColor: 0xffe4c4,
    sunIntensity: 2.1,
    hemiSky: 0x9dc9f2,
    hemiGround: 0x484d56,
    hemiIntensity: 1.05,
    skyTop: 0x4a7bb0,
    skyHorizon: 0xebd7c5,
    fogColor: 0xd9cfc9,
    fogDensity: 0.00068,
    exposure: 1.08,
    nightFactor: 0.1,
  },
  afternoon: {
    label: 'Afternoon',
    hour: 13.5,
    sunElevation: 1.05,
    sunAzimuth: 2.1,
    sunColor: 0xfff8eb,
    sunIntensity: 2.6,
    hemiSky: 0x9ad0ff,
    hemiGround: 0x52574f,
    hemiIntensity: 1.1,
    skyTop: 0x2f6cb0,
    skyHorizon: 0xc2d8ee,
    fogColor: 0xbdd0e2,
    fogDensity: 0.00058,
    exposure: 1.05,
    nightFactor: 0.0,
  },
  goldenHour: {
    label: 'Golden Hour',
    hour: 17.5,
    sunElevation: 0.24,
    sunAzimuth: 4.1,
    sunColor: 0xffba75,
    sunIntensity: 2.5,
    hemiSky: 0x7c93bf,
    hemiGround: 0x4a3d35,
    hemiIntensity: 0.95,
    skyTop: 0x3b4d7d,
    skyHorizon: 0xf4ae78,
    fogColor: 0xd9a17a,
    fogDensity: 0.00072,
    exposure: 1.12,
    nightFactor: 0.22,
  },
  sunset: {
    label: 'Sunset',
    hour: 19.2,
    sunElevation: 0.09,
    sunAzimuth: 4.5,
    sunColor: 0xff7b4e,
    sunIntensity: 1.75,
    hemiSky: 0x5d5685,
    hemiGround: 0x2c2428,
    hemiIntensity: 0.8,
    skyTop: 0x1e2144,
    skyHorizon: 0xdf6e57,
    fogColor: 0x764c56,
    fogDensity: 0.00085,
    exposure: 1.05,
    nightFactor: 0.58,
  },
  night: {
    label: 'Night',
    hour: 23.0,
    sunElevation: 0.42,
    sunAzimuth: 3.4,
    sunColor: 0x89a9e8,
    sunIntensity: 0.65,
    hemiSky: 0x25355a,
    hemiGround: 0x101319,
    hemiIntensity: 0.55,
    skyTop: 0x060912,
    skyHorizon: 0x162038,
    fogColor: 0x111726,
    fogDensity: 0.00095,
    exposure: 1.18,
    nightFactor: 1.0,
  },
};

export interface WeatherConfig {
  label: string;
  gripMultiplier: number;
  roadWetness: number; // 0..1
  rainIntensity: number; // 0..1
  fogMultiplier: number;
  sunDimming: number; // 0..1 multiplier
  sprayAmount: number;
}

export const WEATHER_PRESETS: Record<WeatherType, WeatherConfig> = {
  clear: {
    label: 'Clear',
    gripMultiplier: 1.0,
    roadWetness: 0.0,
    rainIntensity: 0.0,
    fogMultiplier: 1.0,
    sunDimming: 1.0,
    sprayAmount: 0.0,
  },
  cloudy: {
    label: 'Cloudy',
    gripMultiplier: 0.96,
    roadWetness: 0.1,
    rainIntensity: 0.0,
    fogMultiplier: 1.35,
    sunDimming: 0.72,
    sprayAmount: 0.0,
  },
  rain: {
    label: 'Rain',
    gripMultiplier: 0.78,
    roadWetness: 0.85,
    rainIntensity: 0.55,
    fogMultiplier: 1.75,
    sunDimming: 0.52,
    sprayAmount: 0.65,
  },
  heavyRain: {
    label: 'Heavy Rain',
    gripMultiplier: 0.64,
    roadWetness: 1.0,
    rainIntensity: 1.0,
    fogMultiplier: 2.35,
    sunDimming: 0.38,
    sprayAmount: 1.0,
  },
  fog: {
    label: 'Fog',
    gripMultiplier: 0.9,
    roadWetness: 0.35,
    rainIntensity: 0.0,
    fogMultiplier: 3.1,
    sunDimming: 0.58,
    sprayAmount: 0.1,
  },
};

export const REGION_INFO: Record<RegionId, { label: string; subtitle: string; centerX: number; centerZ: number; accent: string }> = {
  downtown: {
    label: 'Metropolitan Downtown',
    subtitle: 'Sculpted skyscrapers, expressways, and multi-lane circuits',
    centerX: 0,
    centerZ: 0,
    accent: '#f59e0b',
  },
  industrial: {
    label: 'Industrial Harbor & Freight',
    subtitle: 'Deepwater container port, curved hangars, and 1.2km drag strip',
    centerX: 820,
    centerZ: 120,
    accent: '#ef4444',
  },
  coastal: {
    label: 'Golden Bay Coastline',
    subtitle: '700m suspension bridge, rocky cliffs, beaches, and Cape Beacon',
    centerX: -320,
    centerZ: 760,
    accent: '#06b6d4',
  },
  mountain: {
    label: 'Alpine Gorge & Dam',
    subtitle: 'Glaciated peaks, canyon river bridge, tunnels, and hydro dam',
    centerX: 200,
    centerZ: -860,
    accent: '#a3a3a3',
  },
  countryside: {
    label: 'Emerald Valley & Farms',
    subtitle: 'Vineyard slopes, rolling meadows, and rural rally trails',
    centerX: -820,
    centerZ: -560,
    accent: '#22c55e',
  },
  futuristic: {
    label: 'Nova Megastructure Sector',
    subtitle: 'Elevated magnetic tracks, holographic plazas, and neon towers',
    centerX: 1380,
    centerZ: -1380,
    accent: '#06b6d4',
  },
  desert: {
    label: 'Sunscorch Canyon & Dunes',
    subtitle: 'Golden dunes, red-rock sandstone arches, and dry riverbed jumps',
    centerX: -1420,
    centerZ: -1380,
    accent: '#f59e0b',
  },
};

export const FIXED_PHYSICS_DT = 1 / 60;
export const MAX_PHYSICS_STEPS = 4;
export const WORLD_HALF_SIZE = 2000; // 4.0 x 4.0 km (16 km2) continuous world
export const CHUNK_SIZE = 256; // 16 x 16 streaming chunks

export interface MapTerrainSplatProfile {
  snowStart: number;
  snowFull: number;
  sandBias: number;
  slopeRockStart: number;
  slopeRockFull: number;
  rockTint: [number, number, number];
}

export interface MapDefinition {
  id: MapId;
  name: string;
  tagline: string;
  sizeLabel: string;
  halfSize: number;
  maxChunkIndex: number;
  defaultTimeOfDay: TimeOfDayPreset;
  defaultWeather: WeatherType;
  accent: string;
  spawnX: number;
  spawnZ: number;
  spawnYaw: number;
  splat: MapTerrainSplatProfile;
}

export const MAP_DEFS: Record<MapId, MapDefinition> = {
  'passo-sera': {
    id: 'passo-sera',
    name: 'Passo Sera Alpine',
    tagline: 'Glaciated peaks, switchbacks, lit stone tunnels & gorge bridge',
    sizeLabel: '2.56 × 2.56 km',
    halfSize: 1280,
    maxChunkIndex: 5,
    defaultTimeOfDay: 'goldenHour',
    defaultWeather: 'cloudy',
    accent: '#94a3b8',
    spawnX: 0,
    spawnZ: 420,
    spawnYaw: 0,
    splat: {
      snowStart: 32.0,
      snowFull: 50.0,
      sandBias: 0.0,
      slopeRockStart: 0.86,
      slopeRockFull: 0.58,
      rockTint: [0.95, 0.97, 1.03],
    },
  },
  'sunscorch-canyon': {
    id: 'sunscorch-canyon',
    name: 'Sunscorch Canyon',
    tagline: 'Red-rock sandstone mesas, sweeping dunes & desert gorge sweepers',
    sizeLabel: '2.56 × 2.56 km',
    halfSize: 1280,
    maxChunkIndex: 5,
    defaultTimeOfDay: 'sunset',
    defaultWeather: 'clear',
    accent: '#f59e0b',
    spawnX: 0,
    spawnZ: 480,
    spawnYaw: 0,
    splat: {
      snowStart: 999.0,
      snowFull: 1020.0,
      sandBias: 0.94,
      slopeRockStart: 0.88,
      slopeRockFull: 0.62,
      rockTint: [1.24, 0.78, 0.55],
    },
  },
  'apex-bay': {
    id: 'apex-bay',
    name: 'Apex Bay Metropolis',
    tagline: 'Downtown towers, suspension bridge, harbor, desert & alpine edge',
    sizeLabel: '4.0 × 4.0 km',
    halfSize: 2000,
    maxChunkIndex: 8,
    defaultTimeOfDay: 'goldenHour',
    defaultWeather: 'clear',
    accent: '#06b6d4',
    spawnX: 0,
    spawnZ: 40,
    spawnYaw: 0,
    splat: {
      snowStart: 38.0,
      snowFull: 56.0,
      sandBias: 0.0,
      slopeRockStart: 0.84,
      slopeRockFull: 0.56,
      rockTint: [1.0, 1.0, 1.0],
    },
  },
};

export const MAP_LIST: MapDefinition[] = [
  MAP_DEFS['passo-sera'],
  MAP_DEFS['sunscorch-canyon'],
  MAP_DEFS['apex-bay'],
];
