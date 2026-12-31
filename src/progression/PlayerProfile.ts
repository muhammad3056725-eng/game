import { GameSettings, PlayerProfile } from '../game/types';
import { getVehicleDefaultCustom } from '../vehicles/VehicleRegistry';

export const SAVE_VERSION = 1;

export function createDefaultSettings(): GameSettings {
  return {
    quality: 'medium',
    handling: 'arcade',
    timeOfDay: 'goldenHour',
    dynamicTime: false,
    weather: 'clear',
    units: 'kmh',
    manualTransmission: false,
    touchSensitivity: 1.0,
    showTouchControls: 'auto',
    cameraMode: 'chase',
    audio: {
      master: 0.75,
      engine: 0.85,
      effects: 0.8,
      music: 0.5,
      environment: 0.65,
    },
  };
}

export function createDefaultProfile(): PlayerProfile {
  return {
    version: SAVE_VERSION,
    credits: 35000,
    xp: 0,
    level: 1,
    activeVehicleId: 'apex-gt4',
    ownedVehicles: ['apex-gt4'],
    customizations: {
      'apex-gt4': getVehicleDefaultCustom('apex-gt4'),
    },
    completedRaces: {},
    bestDriftScores: {},
    discoveredRegions: ['downtown'],
    totalDistanceKm: 0,
    totalDriftScore: 0,
    settings: createDefaultSettings(),
  };
}

export function validateAndMigrateProfile(raw: unknown): PlayerProfile {
  const def = createDefaultProfile();
  if (!raw || typeof raw !== 'object') return def;
  const r = raw as Partial<PlayerProfile>;

  const owned = Array.isArray(r.ownedVehicles) && r.ownedVehicles.length > 0
    ? r.ownedVehicles.filter((x): x is string => typeof x === 'string')
    : def.ownedVehicles;

  const activeId = typeof r.activeVehicleId === 'string' && owned.includes(r.activeVehicleId)
    ? r.activeVehicleId
    : owned[0];

  const mergedSettings: GameSettings = {
    ...def.settings,
    ...(r.settings && typeof r.settings === 'object' ? r.settings : {}),
    audio: {
      ...def.settings.audio,
      ...(r.settings?.audio && typeof r.settings.audio === 'object' ? r.settings.audio : {}),
    },
  };

  return {
    version: SAVE_VERSION,
    credits: typeof r.credits === 'number' && Number.isFinite(r.credits) ? Math.max(0, r.credits) : def.credits,
    xp: typeof r.xp === 'number' && Number.isFinite(r.xp) ? Math.max(0, r.xp) : 0,
    level: typeof r.level === 'number' && Number.isFinite(r.level) ? Math.max(1, r.level) : 1,
    activeVehicleId: activeId,
    ownedVehicles: owned,
    customizations: r.customizations && typeof r.customizations === 'object' ? { ...def.customizations, ...r.customizations } : def.customizations,
    completedRaces: r.completedRaces && typeof r.completedRaces === 'object' ? r.completedRaces : {},
    bestDriftScores: r.bestDriftScores && typeof r.bestDriftScores === 'object' ? r.bestDriftScores : {},
    discoveredRegions: Array.isArray(r.discoveredRegions) && r.discoveredRegions.length > 0 ? r.discoveredRegions : ['downtown'],
    totalDistanceKm: typeof r.totalDistanceKm === 'number' ? r.totalDistanceKm : 0,
    totalDriftScore: typeof r.totalDriftScore === 'number' ? r.totalDriftScore : 0,
    settings: mergedSettings,
  };
}
