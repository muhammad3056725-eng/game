import { GameSettings, PlayerProfile } from '../game/types';
import {
  DEFAULT_ACTIVE_VEHICLE_ID,
  getVehicleDefaultCustom,
  STARTER_VEHICLE_IDS,
  VEHICLE_REGISTRY,
} from '../vehicles/VehicleRegistry';

export const SAVE_VERSION = 1;

export function createDefaultSettings(): GameSettings {
  return {
    quality: 'medium',
    autoQuality: true,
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
  const starterCustomizations: PlayerProfile['customizations'] = {};
  const starterUnlockedParts: NonNullable<PlayerProfile['unlockedParts']> = {};
  for (const vid of STARTER_VEHICLE_IDS) {
    const defCustom = getVehicleDefaultCustom(vid);
    starterCustomizations[vid] = defCustom;
    starterUnlockedParts[vid] = {
      spoilers: [0, defCustom.spoilerStyle],
      bodyKits: [0, defCustom.bodyKit],
      rimStyles: [0, defCustom.rimStyle],
    };
  }
  return {
    version: SAVE_VERSION,
    credits: 35000,
    xp: 0,
    level: 1,
    activeVehicleId: DEFAULT_ACTIVE_VEHICLE_ID,
    ownedVehicles: [...STARTER_VEHICLE_IDS],
    customizations: starterCustomizations,
    unlockedParts: starterUnlockedParts,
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

  const validIds = new Set(VEHICLE_REGISTRY.map((v) => v.id));
  const rawOwned = Array.isArray(r.ownedVehicles)
    ? r.ownedVehicles.filter((x): x is string => typeof x === 'string' && validIds.has(x))
    : [];
  const ownedSet = new Set<string>(rawOwned);
  for (const sid of STARTER_VEHICLE_IDS) {
    ownedSet.add(sid);
  }
  const owned = Array.from(ownedSet);

  const activeId = typeof r.activeVehicleId === 'string' && owned.includes(r.activeVehicleId)
    ? r.activeVehicleId
    : DEFAULT_ACTIVE_VEHICLE_ID;

  const mergedSettings: GameSettings = {
    ...def.settings,
    ...(r.settings && typeof r.settings === 'object' ? r.settings : {}),
    audio: {
      ...def.settings.audio,
      ...(r.settings?.audio && typeof r.settings.audio === 'object' ? r.settings.audio : {}),
    },
  };

  const mergedCustomizations: Record<string, PlayerProfile['customizations'][string]> = {
    ...def.customizations,
  };
  if (r.customizations && typeof r.customizations === 'object') {
    for (const [vid, rawCustom] of Object.entries(r.customizations)) {
      const baseDef = getVehicleDefaultCustom(vid);
      if (rawCustom && typeof rawCustom === 'object') {
        mergedCustomizations[vid] = {
          ...baseDef,
          ...rawCustom,
          upgrades: {
            ...baseDef.upgrades,
            ...(rawCustom.upgrades || {}),
          },
        };
      }
    }
  }

  const mergedUnlockedParts: NonNullable<PlayerProfile['unlockedParts']> = {};
  const rawParts = r.unlockedParts && typeof r.unlockedParts === 'object' ? r.unlockedParts : {};
  for (const vid of owned) {
    const c = mergedCustomizations[vid] || getVehicleDefaultCustom(vid);
    const existing = rawParts[vid];
    const sp = new Set<number>([0, c.spoilerStyle, ...(Array.isArray(existing?.spoilers) ? existing.spoilers : [])]);
    const bk = new Set<number>([0, c.bodyKit, ...(Array.isArray(existing?.bodyKits) ? existing.bodyKits : [])]);
    const rs = new Set<number>([0, c.rimStyle, ...(Array.isArray(existing?.rimStyles) ? existing.rimStyles : [])]);
    mergedUnlockedParts[vid] = {
      spoilers: Array.from(sp),
      bodyKits: Array.from(bk),
      rimStyles: Array.from(rs),
    };
  }

  return {
    version: SAVE_VERSION,
    credits: typeof r.credits === 'number' && Number.isFinite(r.credits) ? Math.max(0, r.credits) : def.credits,
    xp: typeof r.xp === 'number' && Number.isFinite(r.xp) ? Math.max(0, r.xp) : 0,
    level: typeof r.level === 'number' && Number.isFinite(r.level) ? Math.max(1, r.level) : 1,
    activeVehicleId: activeId,
    ownedVehicles: owned,
    customizations: mergedCustomizations,
    unlockedParts: mergedUnlockedParts,
    completedRaces: r.completedRaces && typeof r.completedRaces === 'object' ? r.completedRaces : {},
    bestDriftScores: r.bestDriftScores && typeof r.bestDriftScores === 'object' ? r.bestDriftScores : {},
    discoveredRegions: Array.isArray(r.discoveredRegions) && r.discoveredRegions.length > 0 ? r.discoveredRegions : ['downtown'],
    totalDistanceKm: typeof r.totalDistanceKm === 'number' ? Math.max(0, r.totalDistanceKm) : 0,
    totalDriftScore: typeof r.totalDriftScore === 'number' ? r.totalDriftScore : 0,
    settings: mergedSettings,
  };
}
