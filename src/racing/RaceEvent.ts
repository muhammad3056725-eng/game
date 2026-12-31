import { RaceType, RegionId } from '../game/types';

export interface Waypoint {
  x: number;
  z: number;
}

export interface RaceEventDef {
  id: string;
  name: string;
  region: RegionId;
  type: RaceType;
  laps: number;
  opponents: number;
  rewardCredits: number;
  rewardXp: number;
  description: string;
  targetTimeMs: number;
  targetDrift?: number;
  waypoints: Waypoint[];
}

export const RACE_EVENTS: RaceEventDef[] = [
  {
    id: 'dt-apex-circuit',
    name: 'Downtown Grand Loop',
    region: 'downtown',
    type: 'circuit',
    laps: 2,
    opponents: 3,
    rewardCredits: 12000,
    rewardXp: 350,
    description: 'High-speed night-lit circuit around the glass towers of Metropolitan Downtown.',
    targetTimeMs: 78000,
    waypoints: [
      { x: 0, z: 120 },
      { x: 120, z: 120 },
      { x: 120, z: 0 },
      { x: 120, z: -120 },
      { x: 0, z: -120 },
      { x: -120, z: -120 },
      { x: -120, z: 0 },
      { x: -120, z: 120 },
    ],
  },
  {
    id: 'in-harbor-drag',
    name: 'Foundry Quarter Strip',
    region: 'industrial',
    type: 'drag',
    laps: 1,
    opponents: 3,
    rewardCredits: 9500,
    rewardXp: 260,
    description: 'Pure straight-line acceleration down the wide freight corridor.',
    targetTimeMs: 14000,
    waypoints: [
      { x: 280, z: 80 },
      { x: 410, z: 80 },
      { x: 540, z: 80 },
    ],
  },
  {
    id: 'in-dock-drift',
    name: 'Freight Yard Drift',
    region: 'industrial',
    type: 'drift',
    laps: 2,
    opponents: 2,
    rewardCredits: 14000,
    rewardXp: 380,
    description: 'Link high-angle slides between stacked containers and factory turns.',
    targetTimeMs: 65000,
    targetDrift: 3500,
    waypoints: [
      { x: 280, z: -90 },
      { x: 520, z: -90 },
      { x: 540, z: 80 },
      { x: 520, z: 230 },
      { x: 280, z: 230 },
      { x: 280, z: 80 },
    ],
  },
  {
    id: 'co-pacific-sprint',
    name: 'Coastal Viaduct Sprint',
    region: 'coastal',
    type: 'sprint',
    laps: 1,
    opponents: 3,
    rewardCredits: 16500,
    rewardXp: 440,
    description: 'Flat-out oceanfront sprint across the suspension bridge and western cliffs.',
    targetTimeMs: 42000,
    waypoints: [
      { x: 280, z: 350 },
      { x: 120, z: 340 },
      { x: -40, z: 360 },
      { x: -260, z: 340 },
      { x: -460, z: 240 },
      { x: -490, z: 60 },
      { x: -390, z: -60 },
    ],
  },
  {
    id: 'mt-summit-climb',
    name: 'Alpine Ridge Climb',
    region: 'mountain',
    type: 'checkpoint',
    laps: 1,
    opponents: 3,
    rewardCredits: 19000,
    rewardXp: 520,
    description: 'Elevation-heavy technical climb through rocky hairpins to the peak.',
    targetTimeMs: 54000,
    waypoints: [
      { x: -120, z: -260 },
      { x: -20, z: -360 },
      { x: 210, z: -340 },
      { x: 260, z: -470 },
      { x: 90, z: -490 },
      { x: -110, z: -460 },
    ],
  },
  {
    id: 'cs-rally-trial',
    name: 'Meadow Dirt Time Trial',
    region: 'countryside',
    type: 'timeTrial',
    laps: 1,
    opponents: 0,
    rewardCredits: 13500,
    rewardXp: 360,
    description: 'Beat the clock across loose countryside gravel and farm bends.',
    targetTimeMs: 46000,
    waypoints: [
      { x: -280, z: -160 },
      { x: -470, z: -240 },
      { x: -430, z: -410 },
      { x: -240, z: -370 },
      { x: -320, z: -280 },
      { x: -280, z: -160 },
    ],
  },
  {
    id: 'apex-grand-tour',
    name: 'Apex City Grand Tour',
    region: 'downtown',
    type: 'sprint',
    laps: 1,
    opponents: 3,
    rewardCredits: 28000,
    rewardXp: 780,
    description: 'All-region street epic connecting Downtown, Industrial, Coast, and Mountain.',
    targetTimeMs: 92000,
    waypoints: [
      { x: 0, z: 0 },
      { x: 120, z: 0 },
      { x: 280, z: 80 },
      { x: 280, z: 230 },
      { x: 120, z: 340 },
      { x: -260, z: 340 },
      { x: -490, z: 60 },
      { x: -280, z: -160 },
      { x: -120, z: -260 },
      { x: 90, z: -490 },
    ],
  },
];

export function getRaceEvent(id: string): RaceEventDef | undefined {
  return RACE_EVENTS.find((e) => e.id === id);
}
