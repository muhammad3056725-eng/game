// Career extras: collectibles, achievements, daily challenge, ghost/replay.
// Pure data + logic so it is unit-testable without WebGL.

export interface Collectible { id: string; x: number; z: number; label: string; credits: number }

// 50 apex shards spread across the 4x4 km world (deterministic ring/grid
// placement near region centres and road corridors; y resolved at runtime
// from terrain height).
const ANCHORS: Array<[number, number, string]> = [
  [0, 0, 'Downtown'], [820, 120, 'Harbor'], [-320, 760, 'Coast'], [200, -860, 'Alpine'],
  [-820, -560, 'Red-Rock'], [1500, 1500, 'Neon Sector'], [-1500, -1500, 'Dunes'],
  [1500, -900, 'East Ridge'], [-1500, 900, 'West Bay'], [0, 1700, 'North Shore'],
];
export const COLLECTIBLES: Collectible[] = ANCHORS.flatMap(([ax, az, label], ai) =>
  [0, 1, 2, 3, 4].map((i) => {
    const ang = (i / 5) * Math.PI * 2 + ai * 0.7;
    const r = 90 + i * 70;
    return {
      id: `shard-${ai}-${i}`,
      x: Math.max(-1950, Math.min(1950, Math.round(ax + Math.cos(ang) * r))),
      z: Math.max(-1950, Math.min(1950, Math.round(az + Math.sin(ang) * r))),
      label: `${label} Shard ${i + 1}`,
      credits: 1000 + i * 500,
    };
  })
);

export interface AchievementDef { id: string; label: string; desc: string; credits: number }
export const ACHIEVEMENTS: AchievementDef[] = [
  { id: 'first-win', label: 'First Blood', desc: 'Win any race', credits: 5000 },
  { id: 'ten-events', label: 'Street Regular', desc: 'Clear 10 events', credits: 10000 },
  { id: 'all-regions', label: 'Cartographer', desc: 'Discover every region', credits: 15000 },
  { id: 'drift-50k', label: 'Drift King', desc: 'Bank 50,000 lifetime drift points', credits: 12000 },
  { id: 'distance-100', label: 'Road Tripper', desc: 'Drive 100 km', credits: 8000 },
  { id: 'collector-25', label: 'Shard Hunter', desc: 'Collect 25 apex shards', credits: 15000 },
  { id: 'collector-50', label: 'Apex Complete', desc: 'Collect all 50 apex shards', credits: 50000 },
  { id: 'garage-10', label: 'Collector', desc: 'Own 10 cars', credits: 20000 },
  { id: 'level-10', label: 'Rising Star', desc: 'Reach level 10', credits: 10000 },
];

export interface ProgressStats {
  wins: number; eventsCleared: number; regionsDiscovered: number; regionTotal: number;
  totalDriftScore: number; totalDistanceKm: number; shards: number; carsOwned: number; level: number;
}
export function earnedAchievements(s: ProgressStats): string[] {
  const out: string[] = [];
  if (s.wins >= 1) out.push('first-win');
  if (s.eventsCleared >= 10) out.push('ten-events');
  if (s.regionsDiscovered >= s.regionTotal) out.push('all-regions');
  if (s.totalDriftScore >= 50000) out.push('drift-50k');
  if (s.totalDistanceKm >= 100) out.push('distance-100');
  if (s.shards >= 25) out.push('collector-25');
  if (s.shards >= 50) out.push('collector-50');
  if (s.carsOwned >= 10) out.push('garage-10');
  if (s.level >= 10) out.push('level-10');
  return out;
}

export interface DailyChallenge { dateKey: string; label: string; target: number; credits: number; kind: 'drift' | 'distance' | 'shards' }
export function dailyChallenge(now = new Date()): DailyChallenge {
  const dateKey = now.toISOString().slice(0, 10);
  let h = 0;
  for (const c of dateKey) h = (h * 31 + c.charCodeAt(0)) >>> 0;
  const kinds: DailyChallenge['kind'][] = ['drift', 'distance', 'shards'];
  const kind = kinds[h % 3];
  if (kind === 'drift') return { dateKey, kind, label: 'Bank 8,000 drift points today', target: 8000, credits: 9000 };
  if (kind === 'distance') return { dateKey, kind, label: 'Drive 15 km today', target: 15, credits: 9000 };
  return { dateKey, kind, label: 'Collect 3 apex shards today', target: 3, credits: 9000 };
}

export interface GhostSample { t: number; x: number; y: number; z: number; yaw: number }
export class GhostRecorder {
  samples: GhostSample[] = [];
  private acc = 0;
  reset(): void { this.samples = []; this.acc = 0; }
  record(dt: number, t: number, x: number, y: number, z: number, yaw: number): void {
    this.acc += dt;
    if (this.acc < 0.1) return; // 10 Hz is plenty for a ghost, tiny in save
    this.acc = 0;
    if (this.samples.length < 6000) this.samples.push({ t, x, y, z, yaw });
  }
  sampleAt(t: number): GhostSample | null { return GhostRecorder.sample(this.samples, t); }
  static sample(s: GhostSample[], t: number): GhostSample | null {
    if (!s.length || t < s[0].t || t > s[s.length - 1].t) return null;
    let lo = 0, hi = s.length - 1;
    while (lo < hi) { const mid = (lo + hi) >> 1; if (s[mid].t < t) lo = mid + 1; else hi = mid; }
    const b = s[lo], a = s[Math.max(0, lo - 1)];
    const span = Math.max(1e-6, b.t - a.t);
    const f = Math.max(0, Math.min(1, (t - a.t) / span));
    let dyaw = b.yaw - a.yaw;
    while (dyaw > Math.PI) dyaw -= Math.PI * 2;
    while (dyaw < -Math.PI) dyaw += Math.PI * 2;
    return { t, x: a.x + (b.x - a.x) * f, y: a.y + (b.y - a.y) * f, z: a.z + (b.z - a.z) * f, yaw: a.yaw + dyaw * f };
  }
}
export function sanitizeGhost(raw: unknown): GhostSample[] {
  if (!Array.isArray(raw)) return [];
  return raw.slice(0, 6000).filter((s): s is GhostSample =>
    !!s && typeof s === 'object' && ['t', 'x', 'y', 'z', 'yaw'].every((k) => Number.isFinite((s as Record<string, unknown>)[k])));
}
