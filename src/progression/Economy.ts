import { UpgradeLevels } from '../game/types';

export const UPGRADE_COSTS: Record<keyof UpgradeLevels, [number, number, number]> = {
  engine: [4500, 9500, 16500],
  suspension: [3200, 6800, 12000],
  brakes: [2800, 5800, 10500],
  tires: [3000, 6400, 11500],
  transmission: [3600, 7400, 13000],
};

export function getUpgradeCost(category: keyof UpgradeLevels, currentLevel: number): number | null {
  if (currentLevel >= 3) return null;
  return UPGRADE_COSTS[category][currentLevel];
}

export function xpToLevel(xp: number): number {
  return Math.max(1, Math.floor(Math.sqrt(Math.max(0, xp) / 220)) + 1);
}

export function levelProgress(xp: number): number {
  const lvl = xpToLevel(xp);
  const start = Math.pow(lvl - 1, 2) * 220;
  const end = Math.pow(lvl, 2) * 220;
  return Math.max(0, Math.min(1, (xp - start) / Math.max(1, end - start)));
}

export const COSMETIC_PRICES = {
  spoiler: [0, 1200, 2800, 4200],
  bodyKit: [0, 2500, 5500],
  rimStyle: [0, 900, 1400, 1800],
};
