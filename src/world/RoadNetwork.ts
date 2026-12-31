import { RegionId } from '../game/types';
import { clamp, smoothstep } from '../utils/MathUtils';

export type RoadSurface = 'asphalt' | 'dirt' | 'highway' | 'bridge';

export interface RoadNode {
  id: string;
  x: number;
  y: number;
  z: number;
  region: RegionId;
}

export interface RoadSegment {
  id: string;
  a: RoadNode;
  b: RoadNode;
  width: number;
  surface: RoadSurface;
  region: RegionId;
  speedLimitKmh: number;
  length: number;
  dirX: number;
  dirZ: number;
  hasLights: boolean;
  isShortcut?: boolean;
}

export interface GarageLocation {
  id: string;
  name: string;
  region: RegionId;
  x: number;
  z: number;
  y: number;
}

const SPATIAL_CELL = 64;
const SPATIAL_MIN = -1792;
const SPATIAL_GRID_W = 56; // 56 * 64 = 3584m (-1792 .. +1792)

export class RoadNetwork {
  public readonly nodes = new Map<string, RoadNode>();
  public readonly segments: RoadSegment[] = [];
  public readonly adjacency = new Map<string, RoadSegment[]>();
  public readonly garages: GarageLocation[] = [];
  private readonly spatialGrid: number[][];

  constructor() {
    this.spatialGrid = Array.from({ length: SPATIAL_GRID_W * SPATIAL_GRID_W }, () => []);
    this.buildNetwork();
    this.buildSpatialGrid();
  }

  private addNode(id: string, x: number, y: number, z: number, region: RegionId): RoadNode {
    const node: RoadNode = { id, x, y, z, region };
    this.nodes.set(id, node);
    this.adjacency.set(id, []);
    return node;
  }

  private addSeg(
    idA: string,
    idB: string,
    width: number,
    surface: RoadSurface,
    region: RegionId,
    speedLimitKmh: number,
    hasLights = true,
    isShortcut = false
  ): void {
    const a = this.nodes.get(idA);
    const b = this.nodes.get(idB);
    if (!a || !b) return;
    const dx = b.x - a.x;
    const dz = b.z - a.z;
    const length = Math.hypot(dx, dz) || 1;
    const seg: RoadSegment = {
      id: `${idA}_${idB}`,
      a,
      b,
      width,
      surface,
      region,
      speedLimitKmh,
      length,
      dirX: dx / length,
      dirZ: dz / length,
      hasLights,
      isShortcut,
    };
    this.segments.push(seg);
    this.adjacency.get(idA)?.push(seg);
    this.adjacency.get(idB)?.push(seg);
  }

  private buildNetwork(): void {
    // 1. Metropolitan Downtown Core (-120..120) + Outer Downtown Ring (±260)
    this.addNode('DT_NW', -120, 0, -120, 'downtown');
    this.addNode('DT_N', 0, 0, -120, 'downtown');
    this.addNode('DT_NE', 120, 0, -120, 'downtown');
    this.addNode('DT_W', -120, 0, 0, 'downtown');
    this.addNode('DT_C', 0, 0, 0, 'downtown');
    this.addNode('DT_E', 120, 0, 0, 'downtown');
    this.addNode('DT_SW', -120, 0, 120, 'downtown');
    this.addNode('DT_S', 0, 0, 120, 'downtown');
    this.addNode('DT_SE', 120, 0, 120, 'downtown');

    this.addSeg('DT_NW', 'DT_N', 18, 'asphalt', 'downtown', 85);
    this.addSeg('DT_N', 'DT_NE', 18, 'asphalt', 'downtown', 85);
    this.addSeg('DT_W', 'DT_C', 20, 'asphalt', 'downtown', 90);
    this.addSeg('DT_C', 'DT_E', 20, 'asphalt', 'downtown', 90);
    this.addSeg('DT_SW', 'DT_S', 18, 'asphalt', 'downtown', 85);
    this.addSeg('DT_S', 'DT_SE', 18, 'asphalt', 'downtown', 85);

    this.addSeg('DT_NW', 'DT_W', 18, 'asphalt', 'downtown', 85);
    this.addSeg('DT_W', 'DT_SW', 18, 'asphalt', 'downtown', 85);
    this.addSeg('DT_N', 'DT_C', 20, 'asphalt', 'downtown', 90);
    this.addSeg('DT_C', 'DT_S', 20, 'asphalt', 'downtown', 90);
    this.addSeg('DT_NE', 'DT_E', 18, 'asphalt', 'downtown', 85);
    this.addSeg('DT_E', 'DT_SE', 18, 'asphalt', 'downtown', 85);

    // Downtown Diagonal Express Shortcut Alley
    this.addSeg('DT_C', 'DT_NW', 14, 'asphalt', 'downtown', 135, false, true);

    // Outer Downtown Ring Parkway (±260m)
    this.addNode('DTR_NW', -260, 0, -260, 'downtown');
    this.addNode('DTR_NE', 260, 0, -260, 'downtown');
    this.addNode('DTR_E', 260, 0, 0, 'downtown');
    this.addNode('DTR_SE', 260, 0, 260, 'downtown');
    this.addNode('DTR_SW', -260, 0, 260, 'downtown');
    this.addNode('DTR_W', -260, 0, 0, 'downtown');

    this.addSeg('DTR_NW', 'DTR_NE', 20, 'highway', 'downtown', 115);
    this.addSeg('DTR_NE', 'DTR_E', 20, 'highway', 'downtown', 115);
    this.addSeg('DTR_E', 'DTR_SE', 20, 'highway', 'downtown', 115);
    this.addSeg('DTR_SE', 'DTR_SW', 20, 'highway', 'downtown', 115);
    this.addSeg('DTR_SW', 'DTR_W', 20, 'highway', 'downtown', 115);
    this.addSeg('DTR_W', 'DTR_NW', 20, 'highway', 'downtown', 115);

    this.addSeg('DT_NW', 'DTR_NW', 18, 'asphalt', 'downtown', 95);
    this.addSeg('DT_NE', 'DTR_NE', 18, 'asphalt', 'downtown', 95);
    this.addSeg('DT_E', 'DTR_E', 20, 'asphalt', 'downtown', 100);
    this.addSeg('DT_SE', 'DTR_SE', 18, 'asphalt', 'downtown', 95);
    this.addSeg('DT_SW', 'DTR_SW', 18, 'asphalt', 'downtown', 95);
    this.addSeg('DT_W', 'DTR_W', 20, 'asphalt', 'downtown', 100);

    // 2. Industrial Harbor, Refinery & 1.1km Drag Strip (east: x 520..1240)
    this.addNode('IN_NW', 540, 0.5, -220, 'industrial');
    this.addNode('IN_NE', 1160, 0.5, -220, 'industrial');
    this.addNode('IN_W', 540, 0.2, 110, 'industrial');
    this.addNode('IN_C', 860, 0.2, 110, 'industrial');
    this.addNode('IN_E', 1200, 0.2, 110, 'industrial');
    this.addNode('IN_SW', 540, 0.5, 420, 'industrial');
    this.addNode('IN_SE', 1140, 0.5, 420, 'industrial');
    this.addNode('IN_PORT', 1020, 0.5, 520, 'industrial');

    this.addSeg('DTR_NE', 'IN_NW', 20, 'highway', 'industrial', 130);
    this.addSeg('DTR_E', 'IN_W', 22, 'highway', 'industrial', 135);
    this.addSeg('DTR_SE', 'IN_SW', 18, 'asphalt', 'industrial', 110);
    this.addSeg('IN_NW', 'IN_NE', 18, 'asphalt', 'industrial', 110);
    this.addSeg('IN_NW', 'IN_W', 18, 'asphalt', 'industrial', 100);
    this.addSeg('IN_W', 'IN_C', 24, 'highway', 'industrial', 150); // High-speed Foundry Drag Strip
    this.addSeg('IN_C', 'IN_E', 24, 'highway', 'industrial', 150);
    this.addSeg('IN_NE', 'IN_E', 18, 'asphalt', 'industrial', 105);
    this.addSeg('IN_W', 'IN_SW', 18, 'asphalt', 'industrial', 100);
    this.addSeg('IN_SW', 'IN_SE', 18, 'asphalt', 'industrial', 110);
    this.addSeg('IN_SE', 'IN_E', 18, 'asphalt', 'industrial', 100);
    this.addSeg('IN_SW', 'IN_PORT', 16, 'asphalt', 'industrial', 95);
    this.addSeg('IN_PORT', 'IN_SE', 16, 'asphalt', 'industrial', 95);

    // 3. Coastal Highway, River Estuary Bridge & 700m Golden Bay Suspension Bridge (south & west)
    this.addNode('CO_SE', 840, 4.0, 680, 'coastal');
    this.addNode('CO_E', 420, 5.5, 730, 'coastal');
    this.addNode('CO_S', 180, 6.0, 770, 'coastal');
    this.addNode('CO_SW', -520, 6.5, 730, 'coastal');
    this.addNode('CO_W1', -960, 8.0, 540, 'coastal');
    this.addNode('CO_W2', -1180, 9.0, 140, 'coastal');
    this.addNode('CO_W3', -920, 6.5, -120, 'coastal');
    this.addNode('CO_MID', -380, 2.5, 480, 'coastal');

    this.addSeg('IN_SE', 'CO_SE', 18, 'highway', 'coastal', 125);
    this.addSeg('IN_PORT', 'CO_SE', 18, 'highway', 'coastal', 125);
    this.addSeg('CO_SE', 'CO_E', 20, 'bridge', 'coastal', 145); // River Estuary Bridge
    this.addSeg('DTR_SE', 'CO_E', 18, 'highway', 'coastal', 135);
    this.addSeg('CO_E', 'CO_S', 20, 'highway', 'coastal', 150);
    this.addSeg('DT_S', 'CO_S', 20, 'highway', 'coastal', 140);
    this.addSeg('CO_S', 'CO_SW', 22, 'bridge', 'coastal', 165); // 700m Golden Bay Suspension Bridge
    this.addSeg('DTR_SW', 'CO_MID', 18, 'highway', 'coastal', 125);
    this.addSeg('CO_MID', 'CO_SW', 18, 'highway', 'coastal', 125);
    this.addSeg('CO_SW', 'CO_W1', 20, 'highway', 'coastal', 150);
    this.addSeg('CO_W1', 'CO_W2', 20, 'highway', 'coastal', 150);
    this.addSeg('CO_W2', 'CO_W3', 18, 'highway', 'coastal', 135);
    this.addSeg('CO_W3', 'DTR_W', 18, 'highway', 'coastal', 125);

    // 4. North Alpine Massif, Switchbacks, Canyon Gorge Bridge & Hydroelectric Dam
    this.addNode('MT_BASE_W', -240, 8, -560, 'mountain');
    this.addNode('MT_BASE_E', 240, 8, -560, 'mountain');
    this.addNode('MT_GORGE_E', 660, 14, -560, 'mountain');
    this.addNode('MT_MID_W', -40, 22, -790, 'mountain');
    this.addNode('MT_DAM_W', 360, 25, -830, 'mountain');
    this.addNode('MT_DAM_E', 640, 25, -830, 'mountain');
    this.addNode('MT_HP1', 680, 32, -1080, 'mountain');
    this.addNode('MT_PEAK', 220, 42, -1240, 'mountain');
    this.addNode('MT_HP2', -240, 34, -1140, 'mountain');

    this.addSeg('DTR_NW', 'MT_BASE_W', 16, 'asphalt', 'mountain', 95);
    this.addSeg('DTR_NE', 'MT_BASE_E', 16, 'asphalt', 'mountain', 95);
    this.addSeg('MT_BASE_W', 'MT_BASE_E', 16, 'asphalt', 'mountain', 95);
    this.addSeg('MT_BASE_E', 'MT_GORGE_E', 16, 'bridge', 'mountain', 105); // Canyon Gorge Arch Viaduct
    this.addSeg('IN_NW', 'MT_GORGE_E', 16, 'highway', 'mountain', 110);
    this.addSeg('MT_GORGE_E', 'MT_DAM_E', 15, 'asphalt', 'mountain', 85, false);
    this.addSeg('MT_DAM_E', 'MT_DAM_W', 15, 'bridge', 'mountain', 80); // Hydroelectric Dam Crest Road
    this.addSeg('MT_BASE_W', 'MT_MID_W', 15, 'asphalt', 'mountain', 80, false);
    this.addSeg('MT_BASE_E', 'MT_MID_W', 15, 'asphalt', 'mountain', 80, false);
    this.addSeg('MT_MID_W', 'MT_DAM_W', 15, 'asphalt', 'mountain', 80, false);
    this.addSeg('MT_DAM_E', 'MT_HP1', 14, 'asphalt', 'mountain', 75, false);
    this.addSeg('MT_HP1', 'MT_PEAK', 14, 'asphalt', 'mountain', 70, false);
    this.addSeg('MT_PEAK', 'MT_HP2', 14, 'asphalt', 'mountain', 70, false);
    this.addSeg('MT_HP2', 'MT_MID_W', 14, 'asphalt', 'mountain', 75, false);

    // 5. West Countryside, Agricultural Valley & Northwest Red-Rock Rally Canyon
    this.addNode('CS_S', -620, 4.0, -340, 'countryside');
    this.addNode('CS_W', -1160, 7.0, -480, 'countryside');
    this.addNode('CS_C', -780, 9.0, -680, 'countryside');
    this.addNode('CS_MESA_W', -1180, 18.0, -920, 'countryside');
    this.addNode('CS_NW', -980, 24.0, -1180, 'countryside');
    this.addNode('CS_N', -560, 20.0, -920, 'countryside');

    this.addSeg('CO_W3', 'CS_S', 16, 'asphalt', 'countryside', 105, false);
    this.addSeg('DTR_NW', 'CS_S', 16, 'asphalt', 'countryside', 105, false);
    this.addSeg('CS_S', 'CS_W', 14, 'dirt', 'countryside', 95, false);
    this.addSeg('CO_W3', 'CS_W', 14, 'dirt', 'countryside', 95, false);
    this.addSeg('CS_W', 'CS_MESA_W', 14, 'dirt', 'countryside', 90, false);
    this.addSeg('CS_MESA_W', 'CS_NW', 14, 'dirt', 'countryside', 90, false);
    this.addSeg('CS_NW', 'CS_N', 14, 'dirt', 'countryside', 90, false);
    this.addSeg('CS_N', 'MT_HP2', 14, 'dirt', 'countryside', 85, false);
    this.addSeg('CS_N', 'MT_BASE_W', 14, 'asphalt', 'countryside', 95, false);
    this.addSeg('CS_S', 'CS_C', 14, 'dirt', 'countryside', 95, false);
    this.addSeg('CS_C', 'CS_N', 14, 'dirt', 'countryside', 95, false);
    this.addSeg('CS_C', 'CS_MESA_W', 14, 'dirt', 'countryside', 90, false);

    // 5 Regional Garages across the expansive map
    this.garages.push(
      { id: 'garage-downtown', name: 'Apex Central Garage', region: 'downtown', x: 58, z: 22, y: 0 },
      { id: 'garage-industrial', name: 'Harbor Foundry Bay', region: 'industrial', x: 840, z: 145, y: 0.2 },
      { id: 'garage-coastal', name: 'Pacific Ridge Workshop', region: 'coastal', x: -550, z: 695, y: 6.5 },
      { id: 'garage-mountain', name: 'Alpine Dam Outpost', region: 'mountain', x: 330, z: -805, y: 25 },
      { id: 'garage-countryside', name: 'Red-Rock Rally Depot', region: 'countryside', x: -640, z: -375, y: 4 }
    );
  }

  private buildSpatialGrid(): void {
    const pad = 44;
    for (let i = 0; i < this.segments.length; i++) {
      const s = this.segments[i];
      const hw = s.width * 0.5 + pad;
      const minX = Math.min(s.a.x, s.b.x) - hw;
      const maxX = Math.max(s.a.x, s.b.x) + hw;
      const minZ = Math.min(s.a.z, s.b.z) - hw;
      const maxZ = Math.max(s.a.z, s.b.z) + hw;

      const gx0 = clamp(Math.floor((minX - SPATIAL_MIN) / SPATIAL_CELL), 0, SPATIAL_GRID_W - 1);
      const gx1 = clamp(Math.floor((maxX - SPATIAL_MIN) / SPATIAL_CELL), 0, SPATIAL_GRID_W - 1);
      const gz0 = clamp(Math.floor((minZ - SPATIAL_MIN) / SPATIAL_CELL), 0, SPATIAL_GRID_W - 1);
      const gz1 = clamp(Math.floor((maxZ - SPATIAL_MIN) / SPATIAL_CELL), 0, SPATIAL_GRID_W - 1);

      for (let gx = gx0; gx <= gx1; gx++) {
        for (let gz = gz0; gz <= gz1; gz++) {
          this.spatialGrid[gz * SPATIAL_GRID_W + gx].push(i);
        }
      }
    }
  }

  public getRegionAt(x: number, z: number): RegionId {
    if (x > 380 && z > -380 && z < 560) return 'industrial';
    if (z < -400 && x > -460) return 'mountain';
    if (z < -220 && x <= -460) return 'countryside';
    if (z > 400 || x < -540) return 'coastal';
    return 'downtown';
  }

  /**
   * Returns distance from (x, z) to nearest road centerline, plus interpolated elevation & surface.
   * Accelerated with O(1) spatial hash lookup over SPATIAL_CELL buckets.
   */
  public queryClosestRoad(x: number, z: number): {
    dist: number;
    edgeDist: number;
    y: number;
    surface: RoadSurface;
    segment: RoadSegment;
    t: number;
  } {
    let bestDist = Infinity;
    let bestEdge = Infinity;
    let bestY = 0;
    let bestSurface: RoadSurface = 'asphalt';
    let bestSeg = this.segments[0];
    let bestT = 0;

    const gx = Math.floor((x - SPATIAL_MIN) / SPATIAL_CELL);
    const gz = Math.floor((z - SPATIAL_MIN) / SPATIAL_CELL);
    const candidates =
      gx >= 0 && gx < SPATIAL_GRID_W && gz >= 0 && gz < SPATIAL_GRID_W
        ? this.spatialGrid[gz * SPATIAL_GRID_W + gx]
        : null;

    if (candidates && candidates.length > 0) {
      for (let k = 0; k < candidates.length; k++) {
        const s = this.segments[candidates[k]];
        const abx = s.b.x - s.a.x;
        const abz = s.b.z - s.a.z;
        const apx = x - s.a.x;
        const apz = z - s.a.z;
        const lenSq = abx * abx + abz * abz;
        const t = clamp((apx * abx + apz * abz) / lenSq, 0, 1);
        const cx = s.a.x + abx * t;
        const cz = s.a.z + abz * t;
        const d = Math.hypot(x - cx, z - cz);
        const edge = d - s.width * 0.5;
        if ((edge <= 0 && (bestEdge > 0 || d < bestDist)) || (bestEdge > 0 && edge < bestEdge)) {
          bestDist = d;
          bestEdge = edge;
          bestY = s.a.y + (s.b.y - s.a.y) * t;
          bestSurface = s.surface;
          bestSeg = s;
          bestT = t;
        }
      }
      return {
        dist: bestDist,
        edgeDist: bestEdge,
        y: bestY,
        surface: bestSurface,
        segment: bestSeg,
        t: bestT,
      };
    }

    // Fallback when far off-grid in wilderness
    for (let i = 0; i < this.segments.length; i++) {
      const s = this.segments[i];
      const abx = s.b.x - s.a.x;
      const abz = s.b.z - s.a.z;
      const apx = x - s.a.x;
      const apz = z - s.a.z;
      const lenSq = abx * abx + abz * abz;
      const t = clamp((apx * abx + apz * abz) / lenSq, 0, 1);
      const cx = s.a.x + abx * t;
      const cz = s.a.z + abz * t;
      const d = Math.hypot(x - cx, z - cz);
      const edge = d - s.width * 0.5;
      if ((edge <= 0 && (bestEdge > 0 || d < bestDist)) || (bestEdge > 0 && edge < bestEdge)) {
        bestDist = d;
        bestEdge = edge;
        bestY = s.a.y + (s.b.y - s.a.y) * t;
        bestSurface = s.surface;
        bestSeg = s;
        bestT = t;
      }
    }

    return {
      dist: bestDist,
      edgeDist: bestEdge,
      y: bestY,
      surface: bestSurface,
      segment: bestSeg,
      t: bestT,
    };
  }

  public isOnRoadOrShoulder(x: number, z: number, extraMargin = 4): boolean {
    const q = this.queryClosestRoad(x, z);
    return q.edgeDist < extraMargin;
  }

  public getRoadElevationBlend(x: number, z: number): { y: number; weight: number } {
    const q = this.queryClosestRoad(x, z);
    if (q.edgeDist <= 2) {
      return { y: q.y, weight: 1 };
    }
    if (q.edgeDist >= 26) {
      return { y: q.y, weight: 0 };
    }
    const w = 1 - smoothstep(2, 26, q.edgeDist);
    return { y: q.y, weight: w };
  }
}
