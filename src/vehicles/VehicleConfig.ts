import { ComputedStats, UpgradeLevels, VehicleCategory, VehicleCustomization } from '../game/types';

export type BodySilhouette =
  | 'coupe'
  | 'supercar'
  | 'hypercar'
  | 'muscle'
  | 'jdm'
  | 'euro'
  | 'rally'
  | 'police';

export type BrandDesignId =
  | 'supra'
  | 'porsche'
  | 'gtr'
  | 'mustang'
  | 'bmw'
  | 'rally'
  | 'lambo'
  | 'ferrari'
  | 'hyper';

export type EngineSoundType = 'jdm' | 'muscle' | 'hyper' | 'electric';

export type WheelLayout = '4x4' | '6x6' | 'dually' | 'tracked';

export type BodyArchetype =
  | 'hatchback'
  | 'sedan'
  | 'wagon'
  | 'towncar'
  | 'cargovan'
  | 'muscle69'
  | 'hellcat'
  | 'elcamino'
  | 'chevelle'
  | 'r34'
  | 'supra'
  | 'rx7'
  | 'm4'
  | 'rally'
  | 'wrangler'
  | 'baja'
  | 'dually'
  | 'luxsuv'
  | 'truck6x6'
  | 'exotic488'
  | 'wedge80s'
  | 'hypercar'
  | 'chiron'
  | 'policeSedan'
  | 'policeCoupe'
  | 'swat'
  | 'ambulance'
  | 'bus'
  | 'semitruck'
  | 'bulldozer';

export interface BaseVehicleSpec {
  id: string;
  name: string;
  manufacturer: string;
  brandHomage: string;
  tier: number;
  designId: BrandDesignId;
  bodyArchetype: BodyArchetype;
  wheelLayout?: WheelLayout;
  soundType: EngineSoundType;
  modelUrl?: string;
  category: VehicleCategory;
  silhouette: BodySilhouette;
  price: number;
  unlockedByDefault: boolean;
  defaultColor: string;
  defaultRimColor?: string;
  defaultInteriorColor: string;
  defaultInteriorAccent: string;
  defaultStripeColor?: string | null;
  defaultSpoilerStyle?: number;
  defaultBodyKit?: number;
  length: number;
  width: number;
  height: number;
  wheelbase: number;
  trackWidth: number;
  wheelRadius: number;
  wheelWidth: number;
  mass: number; // kg
  enginePowerKw: number; // kW
  peakTorqueNm: number;
  maxRpm: number;
  idleRpm: number;
  gearRatios: number[]; // forward gears
  finalDrive: number;
  drivetrain: 'RWD' | 'AWD' | 'FWD';
  tireGrip: number; // lateral/longitudinal base mu
  brakeForce: number; // N
  maxSteerAngle: number; // rad
  suspensionStiffness: number;
  suspensionDamping: number;
  suspensionRestLength: number;
  dragCoefficient: number;
  downforce: number;
  centerOfMassY: number;
  accentColor: string;
}

export interface EffectiveVehicleSpec extends BaseVehicleSpec {
  computedStats: ComputedStats;
}

export function createDefaultCustomization(
  paintColor: string,
  opts?: {
    rimColor?: string;
    caliperColor?: string;
    interiorColor?: string;
    interiorAccent?: string;
    stripeColor?: string | null;
    spoilerStyle?: number;
    bodyKit?: number;
  }
): VehicleCustomization {
  return {
    paintColor,
    paintFinish: 'metallic',
    stripeColor: opts?.stripeColor ?? null,
    caliperColor: opts?.caliperColor ?? '#f59e0b',
    rimStyle: 0,
    rimColor: opts?.rimColor ?? '#d6dce5',
    spoilerStyle: opts?.spoilerStyle ?? 0,
    bodyKit: opts?.bodyKit ?? 0,
    exhaustStyle: 0,
    windowTint: 0.25,
    interiorColor: opts?.interiorColor ?? '#1c1f26',
    interiorAccent: opts?.interiorAccent ?? '#f59e0b',
    rideHeight: 0,
    camberDeg: 1.0,
    upgrades: {
      engine: 0,
      suspension: 0,
      brakes: 0,
      tires: 0,
      transmission: 0,
    },
  };
}

export function computeEffectiveSpec(
  base: BaseVehicleSpec,
  upgrades: UpgradeLevels
): EffectiveVehicleSpec {
  const engMul = 1 + upgrades.engine * 0.11;
  const suspMul = 1 + upgrades.suspension * 0.1;
  const brakeMul = 1 + upgrades.brakes * 0.13;
  const tireMul = 1 + upgrades.tires * 0.095;
  const transBonus = upgrades.transmission * 0.04;

  const enginePowerKw = base.enginePowerKw * engMul;
  const peakTorqueNm = base.peakTorqueNm * engMul;
  const tireGrip = base.tireGrip * tireMul;
  const brakeForce = base.brakeForce * brakeMul;
  const suspensionStiffness = base.suspensionStiffness * suspMul;
  const suspensionDamping = base.suspensionDamping * (1 + upgrades.suspension * 0.08);
  const finalDrive = base.finalDrive * (1 - transBonus * 0.35);
  const maxRpm = Math.round(base.maxRpm + upgrades.engine * 250);
  const mass = Math.round(base.mass * (1 - upgrades.suspension * 0.015 - upgrades.engine * 0.008));

  const topSpeedKmh = Math.round(
    Math.min(440, Math.pow(enginePowerKw / (base.dragCoefficient * 0.56), 0.365) * 44.5 * (1 + transBonus))
  );
  const powerToWeight = enginePowerKw / (mass / 1000);
  const acceleration = Math.round(Math.min(100, (powerToWeight / 4.9) * 100));
  const handling = Math.round(
    Math.min(100, (tireGrip - 0.72) * 58 + (suspensionStiffness / 65) * 20 + base.downforce * 15)
  );
  const braking = Math.round(Math.min(100, (brakeForce / mass / 13.8) * 100));
  const powerHp = Math.round(enginePowerKw * 1.341);

  return {
    ...base,
    mass,
    enginePowerKw,
    peakTorqueNm,
    maxRpm,
    finalDrive,
    tireGrip,
    brakeForce,
    suspensionStiffness,
    suspensionDamping,
    computedStats: {
      topSpeedKmh,
      acceleration,
      handling,
      braking,
      powerHp,
      weightKg: mass,
    },
  };
}
