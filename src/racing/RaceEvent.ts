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
    description: 'High-speed night-lit circuit around the sculpted towers of Metropolitan Downtown.',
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
    description: 'Full-throttle acceleration blast down the 1.2 km harbor freight expressway.',
    targetTimeMs: 18500,
    waypoints: [
      { x: 540, z: 110 },
      { x: 860, z: 110 },
      { x: 1200, z: 110 },
    ],
  },
  {
    id: 'in-dock-drift',
    name: 'Freight Yard Drift',
    region: 'industrial',
    type: 'drift',
    laps: 2,
    opponents: 2,
    rewardCredits: 15500,
    rewardXp: 410,
    description: 'Link long high-angle drifts between arched hangars and deepwater dock turns.',
    targetTimeMs: 84000,
    targetDrift: 4000,
    waypoints: [
      { x: 540, z: -220 },
      { x: 1160, z: -220 },
      { x: 1200, z: 110 },
      { x: 1140, z: 420 },
      { x: 540, z: 420 },
      { x: 540, z: 110 },
    ],
  },
  {
    id: 'co-pacific-sprint',
    name: 'Coastal Viaduct Sprint',
    region: 'coastal',
    type: 'sprint',
    laps: 1,
    opponents: 3,
    rewardCredits: 19500,
    rewardXp: 510,
    description: 'Flat-out oceanfront sprint across the Estuary Bridge and 700m Golden Bay Suspension Bridge.',
    targetTimeMs: 68000,
    waypoints: [
      { x: 840, z: 680 },
      { x: 420, z: 730 },
      { x: 180, z: 770 },
      { x: -520, z: 730 },
      { x: -960, z: 540 },
      { x: -1180, z: 140 },
      { x: -920, z: -120 },
    ],
  },
  {
    id: 'mt-summit-climb',
    name: 'Alpine Ridge & Dam Climb',
    region: 'mountain',
    type: 'checkpoint',
    laps: 1,
    opponents: 3,
    rewardCredits: 22500,
    rewardXp: 600,
    description: 'Climb through the Canyon Gorge viaduct, across the Hydro Dam crest, and up to the snow summit.',
    targetTimeMs: 74000,
    waypoints: [
      { x: -240, z: -560 },
      { x: 240, z: -560 },
      { x: 660, z: -560 },
      { x: 640, z: -830 },
      { x: 360, z: -830 },
      { x: 680, z: -1080 },
      { x: 220, z: -1240 },
      { x: -240, z: -1140 },
    ],
  },
  {
    id: 'cs-rally-trial',
    name: 'Red-Rock Canyon Rally',
    region: 'countryside',
    type: 'timeTrial',
    laps: 1,
    opponents: 0,
    rewardCredits: 16500,
    rewardXp: 440,
    description: 'Beat the clock across terraced sandstone mesas, gravel washes, and farm backroads.',
    targetTimeMs: 64000,
    waypoints: [
      { x: -620, z: -340 },
      { x: -1160, z: -480 },
      { x: -1180, z: -920 },
      { x: -980, z: -1180 },
      { x: -560, z: -920 },
      { x: -780, z: -680 },
      { x: -620, z: -340 },
    ],
  },
  {
    id: 'apex-grand-tour',
    name: 'Apex Island Grand Tour',
    region: 'downtown',
    type: 'sprint',
    laps: 1,
    opponents: 3,
    rewardCredits: 36000,
    rewardXp: 980,
    description: 'Epic 5-region cross-island championship connecting City, Port, Golden Bay, Mesas, and Alpine Dam.',
    targetTimeMs: 138000,
    waypoints: [
      { x: 0, z: 0 },
      { x: 260, z: 0 },
      { x: 540, z: 110 },
      { x: 1140, z: 420 },
      { x: 420, z: 730 },
      { x: -520, z: 730 },
      { x: -1180, z: 140 },
      { x: -620, z: -340 },
      { x: -560, z: -920 },
      { x: 220, z: -1240 },
      { x: 360, z: -830 },
    ],
  },
];

export function getRaceEvent(id: string): RaceEventDef | undefined {
  return RACE_EVENTS.find((e) => e.id === id);
}

export interface CareerChapter {
  id: string;
  title: string;
  subtitle: string;
  rivalName: string;
  rivalTagline: string;
  rewardCredits: number;
  eventIds: string[];
}

// Career chapters group the existing race events into a progression arc
// for the Career screen; every eventId must resolve via getRaceEvent.
export const CAREER_CHAPTERS: CareerChapter[] = [
  {
    id: 'ch1-city-lights',
    title: 'Chapter 1 — City Lights',
    subtitle: 'Make a name downtown and at the harbor.',
    rivalName: 'Vex',
    rivalTagline: 'Downtown’s self-styled king of the loop.',
    rewardCredits: 25000,
    eventIds: ['dt-apex-circuit', 'in-harbor-drag', 'in-dock-drift'],
  },
  {
    id: 'ch2-open-road',
    title: 'Chapter 2 — Open Road',
    subtitle: 'Coast, summit and canyon: prove it outside the city.',
    rivalName: 'Marisol',
    rivalTagline: 'Unbeaten on the coastal viaduct.',
    rewardCredits: 40000,
    eventIds: ['co-pacific-sprint', 'mt-summit-climb', 'cs-rally-trial'],
  },
  {
    id: 'ch3-grand-tour',
    title: 'Chapter 3 — The Grand Tour',
    subtitle: 'One race across all five regions for the island crown.',
    rivalName: 'The Apex',
    rivalTagline: 'Nobody has seen them lose.',
    rewardCredits: 100000,
    eventIds: ['apex-grand-tour'],
  },
];
