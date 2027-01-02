import { QualityProfile } from '../game/types';
import { VehicleLodLevel } from './GltfCarLoader';

export interface LodThresholds {
  /** Distance (m) below which a nearby rival keeps full LOD0 detail */
  lod0Max: number;
  /** Distance (m) below which a rival keeps mid LOD1 detail */
  lod1Max: number;
  /** Dead-band hysteresis (m) to prevent popping back and forth across thresholds */
  hysteresis: number;
}

export const VEHICLE_LOD_THRESHOLDS: Record<QualityProfile, LodThresholds> = {
  high: { lod0Max: 40, lod1Max: 110, hysteresis: 6 },
  medium: { lod0Max: 24, lod1Max: 85, hysteresis: 6 },
  low: { lod0Max: 0, lod1Max: 55, hysteresis: 5 },
};

/**
 * Selects the optimal vehicle GLB LOD level with hysteresis.
 * Player vehicles and garage showcase cars always return 'lod0'.
 */
export function selectVehicleLod(
  distanceMeters: number,
  isPlayer: boolean,
  quality: QualityProfile,
  previousLod?: VehicleLodLevel
): VehicleLodLevel {
  if (isPlayer) return 'lod0';
  const d = Number.isFinite(distanceMeters) ? Math.max(0, distanceMeters) : 0;
  const t = VEHICLE_LOD_THRESHOLDS[quality];

  if (!previousLod) {
    if (d < t.lod0Max) return 'lod0';
    if (d < t.lod1Max) return 'lod1';
    return 'lod2';
  }

  const h = t.hysteresis;
  if (previousLod === 'lod0') {
    if (d > t.lod1Max + h) return 'lod2';
    if (d > t.lod0Max + h) return 'lod1';
    return 'lod0';
  }
  if (previousLod === 'lod1') {
    if (d < t.lod0Max - h && t.lod0Max > 0) return 'lod0';
    if (d > t.lod1Max + h) return 'lod2';
    return 'lod1';
  }
  // previousLod === 'lod2'
  if (d < t.lod0Max - h && t.lod0Max > 0) return 'lod0';
  if (d < t.lod1Max - h) return 'lod1';
  return 'lod2';
}
