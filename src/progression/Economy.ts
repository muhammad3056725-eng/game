import { UpgradeLevels } from '../game/types';

export const UPGRADE_COSTS: Record<keyof UpgradeLevels, [number, number, number]> = {
  engine: [4500, 9500, 16500],
  suspension: [3200, 6800, 12000],
  brakes: [2800, 5800, 10500],
  tires: [3000, 6400, 11500],
  transmission: [3600, 7400, 13000],
};

export function getUpgradeCost(category: keyof UpgradeLevels, currentLevel: number): number | null {
  // NaN / fractional / negative levels used to index the cost table with
  // NaN or -1 and return undefined, which purchase checks then compared
  // credits against (always false) and "bought" a NaN level for free.
  if (!Number.isFinite(currentLevel)) return null;
  const level = Math.floor(currentLevel);
  if (level < 0 || level >= 3) return null;
  return UPGRADE_COSTS[category][level];
}

function safeXp(xp: number): number {
  return Number.isFinite(xp) ? Math.max(0, xp) : 0;
}

export function xpToLevel(xp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(safeXp(xp) / 220)) + 1);
}

export function levelProgress(xp: number): number {
  const safe = safeXp(xp);
  const lvl = xpToLevel(safe);
  const start = Math.pow(lvl - 1, 2) * 220;
  const end = Math.pow(lvl, 2) * 220;
  return Math.max(0, Math.min(1, (safe - start) / Math.max(1, end - start)));
}

export const COSMETIC_PRICES = {
  spoiler: [0, 1200, 2800, 4200],
  bodyKit: [0, 2500, 5500],
  rimStyle: [0, 900, 1400, 1800],
};
