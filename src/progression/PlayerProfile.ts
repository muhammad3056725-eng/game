import { GameSettings, PlayerProfile, RegionId, UpgradeLevels, VehicleCustomization } from '../game/types';
import { xpToLevel } from './Economy';
import {
  DEFAULT_ACTIVE_VEHICLE_ID,
  getVehicleDefaultCustom,
  resolveVehicleId,
  STARTER_VEHICLE_IDS,
  VEHICLE_REGISTRY,
} from '../vehicles/VehicleRegistry';

export const SAVE_VERSION = 1;

export function createDefaultSettings(): GameSettings {
  return {
    selectedMapId: 'passo-sera',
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
    collectibles: [],
    achievements: [],
    totalDistanceKm: 0,
    totalDriftScore: 0,
    settings: createDefaultSettings(),
  };
}

// --- Save sanitisation helpers -------------------------------------------
// A corrupted / hand-edited save must never smuggle NaN, Infinity,
// fractional or out-of-range values into the game: NaN credits poison
// every purchase comparison, an upgrade level of 99 (or NaN) breaks
// getUpgradeCost and computeEffectiveSpec, and NaN totals stay NaN
// forever once added to. Everything numeric is clamped to its legal
// range here, on load AND on save (see SaveManager).

export const MAX_CREDITS = 999_999_999;
export const MAX_XP = 10_000_000;
const MAX_TOTAL_DISTANCE_KM = 10_000_000;
const MAX_TOTAL_DRIFT_SCORE = 1_000_000_000;

function clampNum(raw: unknown, min: number, max: number, fallback: number): number {
  return typeof raw === 'number' && Number.isFinite(raw)
    ? Math.max(min, Math.min(max, raw))
    : fallback;
}

function clampInt(raw: unknown, min: number, max: number, fallback: number): number {
  return Math.floor(clampNum(raw, min, max, fallback));
}

function pickEnum<T extends string>(raw: unknown, allowed: readonly T[], fallback: T): T {
  return typeof raw === 'string' && (allowed as readonly string[]).includes(raw)
    ? (raw as T)
    : fallback;
}

function isRecord(raw: unknown): raw is Record<string, unknown> {
  return !!raw && typeof raw === 'object' && !Array.isArray(raw);
}

const HEX_COLOR = /^#[0-9a-fA-F]{3,8}$/;
function pickColor(raw: unknown, fallback: string): string {
  return typeof raw === 'string' && HEX_COLOR.test(raw) ? raw : fallback;
}

export function sanitizeSettings(raw: unknown): GameSettings {
  const def = createDefaultSettings();
  const r = isRecord(raw) ? raw : {};
  const audio = isRecord(r.audio) ? r.audio : {};
  return {
    selectedMapId: pickEnum(r.selectedMapId, ['passo-sera', 'sunscorch-canyon', 'apex-bay'] as const, 'passo-sera'),
    quality: pickEnum(r.quality, ['high', 'medium', 'low'] as const, def.quality),
    autoQuality: typeof r.autoQuality === 'boolean' ? r.autoQuality : def.autoQuality,
    handling: pickEnum(r.handling, ['arcade', 'sport', 'simulation'] as const, def.handling),
    timeOfDay: pickEnum(
      r.timeOfDay,
      ['morning', 'afternoon', 'goldenHour', 'sunset', 'night'] as const,
      def.timeOfDay
    ),
    dynamicTime: typeof r.dynamicTime === 'boolean' ? r.dynamicTime : def.dynamicTime,
    weather: pickEnum(r.weather, ['clear', 'cloudy', 'rain', 'heavyRain', 'fog'] as const, def.weather),
    units: pickEnum(r.units, ['kmh', 'mph'] as const, def.units),
    manualTransmission:
      typeof r.manualTransmission === 'boolean' ? r.manualTransmission : def.manualTransmission,
    touchSensitivity: clampNum(r.touchSensitivity, 0.5, 1.5, def.touchSensitivity),
    showTouchControls: pickEnum(r.showTouchControls, ['auto', 'on', 'off'] as const, def.showTouchControls),
    cameraMode: pickEnum(
      r.cameraMode,
      ['chase', 'closeChase', 'hood', 'bumper', 'cockpit', 'dash', 'orbit', 'cinematic'] as const,
      def.cameraMode
    ),
    audio: {
      master: clampNum(audio.master, 0, 1, def.audio.master),
      engine: clampNum(audio.engine, 0, 1, def.audio.engine),
      effects: clampNum(audio.effects, 0, 1, def.audio.effects),
      music: clampNum(audio.music, 0, 1, def.audio.music),
      environment: clampNum(audio.environment, 0, 1, def.audio.environment),
    },
  };
}

const UPGRADE_KEYS: Array<keyof UpgradeLevels> = [
  'engine',
  'suspension',
  'brakes',
  'tires',
  'transmission',
];

export function sanitizeUpgrades(raw: unknown, fallback: UpgradeLevels): UpgradeLevels {
  const r = isRecord(raw) ? raw : {};
  const out = { ...fallback };
  for (const key of UPGRADE_KEYS) {
    // Upgrade levels are integers 0..3; anything else (NaN, 99, -1, 1.5,
    // "3") is clamped/floored into range or replaced by the default.
    out[key] = clampInt(r[key], 0, 3, clampInt(fallback[key], 0, 3, 0));
  }
  return out;
}

export function sanitizeCustomization(
  vehicleId: string,
  raw: unknown
): VehicleCustomization {
  const base = getVehicleDefaultCustom(vehicleId);
  const r = isRecord(raw) ? raw : {};
  return {
    paintColor: pickColor(r.paintColor, base.paintColor),
    paintFinish: pickEnum(
      r.paintFinish,
      ['metallic', 'matte', 'gloss', 'satin', 'pearl'] as const,
      base.paintFinish
    ),
    stripeColor:
      r.stripeColor === null ? null : pickColor(r.stripeColor, base.stripeColor ?? '#ffffff'),
    caliperColor: pickColor(r.caliperColor, base.caliperColor),
    rimStyle: clampInt(r.rimStyle, 0, 3, base.rimStyle),
    rimColor: pickColor(r.rimColor, base.rimColor),
    spoilerStyle: clampInt(r.spoilerStyle, 0, 3, base.spoilerStyle),
    bodyKit: clampInt(r.bodyKit, 0, 2, base.bodyKit),
    exhaustStyle: clampInt(r.exhaustStyle, 0, 2, base.exhaustStyle),
    windowTint: clampNum(r.windowTint, 0, 0.9, base.windowTint),
    interiorColor: pickColor(r.interiorColor, base.interiorColor),
    interiorAccent: pickColor(r.interiorAccent, base.interiorAccent),
    rideHeight: clampNum(r.rideHeight, -0.06, 0.06, base.rideHeight),
    camberDeg: clampNum(r.camberDeg, 0, 8, base.camberDeg),
    upgrades: sanitizeUpgrades(r.upgrades, base.upgrades),
  };
}

function sanitizePartList(raw: unknown, max: number, mustInclude: number[]): number[] {
  const set = new Set<number>(mustInclude.map((n) => clampInt(n, 0, max, 0)));
  if (Array.isArray(raw)) {
    for (const v of raw) {
      if (typeof v === 'number' && Number.isFinite(v)) {
        set.add(Math.max(0, Math.min(max, Math.floor(v))));
      }
    }
  }
  return Array.from(set).sort((a, b) => a - b);
}

export function validateAndMigrateProfile(raw: unknown): PlayerProfile {
  const def = createDefaultProfile();
  if (!isRecord(raw)) return def;
  const r = raw as Partial<PlayerProfile> & Record<string, unknown>;

  const validIds = new Set(VEHICLE_REGISTRY.map((v) => v.id));
  const rawOwned = Array.isArray(r.ownedVehicles)
    ? r.ownedVehicles
        .filter((x): x is string => typeof x === 'string')
        .map((x) => resolveVehicleId(x))
        .filter((x) => validIds.has(x))
    : [];
  const ownedSet = new Set<string>(rawOwned);
  for (const sid of STARTER_VEHICLE_IDS) {
    ownedSet.add(sid);
  }
  const owned = Array.from(ownedSet);

  const resolvedActive = typeof r.activeVehicleId === 'string' ? resolveVehicleId(r.activeVehicleId) : '';
  const activeId = resolvedActive && owned.includes(resolvedActive)
    ? resolvedActive
    : DEFAULT_ACTIVE_VEHICLE_ID;

  const mergedCustomizations: Record<string, VehicleCustomization> = {
    ...def.customizations,
  };
  if (isRecord(r.customizations)) {
    for (const [rawVid, rawCustom] of Object.entries(r.customizations)) {
      const vid = resolveVehicleId(rawVid);
      if (!validIds.has(vid) || !isRecord(rawCustom)) continue;
      if (rawVid !== vid && mergedCustomizations[vid]) continue;
      mergedCustomizations[vid] = sanitizeCustomization(vid, rawCustom);
    }
  }
  for (const vid of owned) {
    if (!mergedCustomizations[vid]) {
      mergedCustomizations[vid] = getVehicleDefaultCustom(vid);
    }
  }

  const mergedUnlockedParts: NonNullable<PlayerProfile['unlockedParts']> = {};
  const rawParts: Record<string, unknown> = {};
  if (isRecord(r.unlockedParts)) {
    for (const [rawVid, val] of Object.entries(r.unlockedParts)) {
      const vid = resolveVehicleId(rawVid);
      if (rawVid !== vid && vid in rawParts) continue;
      rawParts[vid] = val;
    }
  }
  for (const vid of owned) {
    const c = mergedCustomizations[vid];
    const existing = isRecord(rawParts[vid]) ? (rawParts[vid] as Record<string, unknown>) : {};
    mergedUnlockedParts[vid] = {
      spoilers: sanitizePartList(existing.spoilers, 3, [0, c.spoilerStyle]),
      bodyKits: sanitizePartList(existing.bodyKits, 2, [0, c.bodyKit]),
      rimStyles: sanitizePartList(existing.rimStyles, 3, [0, c.rimStyle]),
    };
  }

  const completedRaces: PlayerProfile['completedRaces'] = Object.fromEntries(
    (isRecord(r.completedRaces) ? Object.entries(r.completedRaces) : [])
      .filter(([, v]) => isRecord(v))
      .map(([eventId, v]) => {
        const rec = v as Record<string, unknown>;
        return [
          eventId,
          {
            bestTimeMs: clampInt(rec.bestTimeMs, 1, 3_600_000, 3_600_000),
            bestPosition: clampInt(rec.bestPosition, 1, 99, 99),
            wins: clampInt(rec.wins, 0, 1_000_000, 0),
          },
        ] as const;
      })
  );

  const bestDriftScores: PlayerProfile['bestDriftScores'] = Object.fromEntries(
    (isRecord(r.bestDriftScores) ? Object.entries(r.bestDriftScores) : [])
      .filter(([, v]) => typeof v === 'number' && Number.isFinite(v))
      .map(([eventId, v]) => [eventId, clampInt(v, 0, MAX_TOTAL_DRIFT_SCORE, 0)] as const)
  );

  const validRegions: RegionId[] = ['downtown', 'industrial', 'coastal', 'mountain', 'countryside', 'futuristic', 'desert'];
  const discovered = Array.isArray(r.discoveredRegions)
    ? Array.from(
        new Set(
          r.discoveredRegions.filter((x): x is RegionId =>
            validRegions.includes(x as RegionId)
          )
        )
      )
    : [];
  if (!discovered.includes('downtown')) discovered.unshift('downtown');

  const xp = clampInt(r.xp, 0, MAX_XP, 0);
  return {
    version: SAVE_VERSION,
    credits: clampInt(r.credits, 0, MAX_CREDITS, def.credits),
    xp,
    // Level is derived from XP everywhere else in the game; a saved
    // level that disagrees (or is NaN/huge) must not survive a load.
    level: xpToLevel(xp),
    activeVehicleId: activeId,
    ownedVehicles: owned,
    customizations: mergedCustomizations,
    unlockedParts: mergedUnlockedParts,
    completedRaces,
    bestDriftScores,
    discoveredRegions: discovered,
    collectibles: Array.isArray(r.collectibles)
      ? Array.from(new Set(r.collectibles.filter((x): x is string => typeof x === 'string'))).slice(0, 500)
      : [],
    achievements: Array.isArray(r.achievements)
      ? Array.from(new Set(r.achievements.filter((x): x is string => typeof x === 'string'))).slice(0, 500)
      : [],
    dailyClaimed: typeof r.dailyClaimed === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(r.dailyClaimed)
      ? r.dailyClaimed
      : undefined,
    totalDistanceKm: clampNum(r.totalDistanceKm, 0, MAX_TOTAL_DISTANCE_KM, 0),
    totalDriftScore: clampInt(r.totalDriftScore, 0, MAX_TOTAL_DRIFT_SCORE, 0),
    settings: sanitizeSettings(r.settings),
  };
}
