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

export class RoadNetwork {
  public readonly nodes = new Map<string, RoadNode>();
  public readonly segments: RoadSegment[] = [];
  public readonly adjacency = new Map<string, RoadSegment[]>();
  public readonly garages: GarageLocation[] = [];

  constructor() {
    this.buildNetwork();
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
    // 1. Metropolitan Downtown Grid (central flat plaza, y = 0)
    this.addNode('DT_NW', -120, 0, -120, 'downtown');
    this.addNode('DT_N', 0, 0, -120, 'downtown');
    this.addNode('DT_NE', 120, 0, -120, 'downtown');
    this.addNode('DT_W', -120, 0, 0, 'downtown');
    this.addNode('DT_C', 0, 0, 0, 'downtown');
    this.addNode('DT_E', 120, 0, 0, 'downtown');
    this.addNode('DT_SW', -120, 0, 120, 'downtown');
    this.addNode('DT_S', 0, 0, 120, 'downtown');
    this.addNode('DT_SE', 120, 0, 120, 'downtown');

    this.addSeg('DT_NW', 'DT_N', 18, 'asphalt', 'downtown', 75);
    this.addSeg('DT_N', 'DT_NE', 18, 'asphalt', 'downtown', 75);
    this.addSeg('DT_W', 'DT_C', 20, 'asphalt', 'downtown', 80);
    this.addSeg('DT_C', 'DT_E', 20, 'asphalt', 'downtown', 80);
    this.addSeg('DT_SW', 'DT_S', 18, 'asphalt', 'downtown', 75);
    this.addSeg('DT_S', 'DT_SE', 18, 'asphalt', 'downtown', 75);

    this.addSeg('DT_NW', 'DT_W', 18, 'asphalt', 'downtown', 75);
    this.addSeg('DT_W', 'DT_SW', 18, 'asphalt', 'downtown', 75);
    this.addSeg('DT_N', 'DT_C', 20, 'asphalt', 'downtown', 80);
    this.addSeg('DT_C', 'DT_S', 20, 'asphalt', 'downtown', 80);
    this.addSeg('DT_NE', 'DT_E', 18, 'asphalt', 'downtown', 75);
    this.addSeg('DT_E', 'DT_SE', 18, 'asphalt', 'downtown', 75);

    // Downtown Diagonal Shortcut Alley (DT_C -> DT_NW) cutting straight across plaza
    this.addSeg('DT_C', 'DT_NW', 14, 'asphalt', 'downtown', 130, false, true);

    // 2. Industrial District (east: x 280..540)
    this.addNode('IN_NW', 280, 0, -90, 'industrial');
    this.addNode('IN_NE', 520, 0, -90, 'industrial');
    this.addNode('IN_W', 280, 0, 80, 'industrial');
    this.addNode('IN_C', 410, 0, 80, 'industrial');
    this.addNode('IN_E', 540, 0, 80, 'industrial');
    this.addNode('IN_SW', 280, 0, 230, 'industrial');
    this.addNode('IN_SE', 520, 0, 230, 'industrial');

    this.addSeg('DT_NE', 'IN_NW', 18, 'highway', 'industrial', 110);
    this.addSeg('DT_E', 'IN_W', 18, 'highway', 'industrial', 110);
    this.addSeg('DT_SE', 'IN_SW', 16, 'asphalt', 'industrial', 90);
    this.addSeg('IN_NW', 'IN_NE', 16, 'asphalt', 'industrial', 90);
    this.addSeg('IN_NW', 'IN_W', 16, 'asphalt', 'industrial', 85);
    this.addSeg('IN_W', 'IN_C', 22, 'asphalt', 'industrial', 120); // Drag / drift strip
    this.addSeg('IN_C', 'IN_E', 22, 'asphalt', 'industrial', 120);
    this.addSeg('IN_NE', 'IN_E', 16, 'asphalt', 'industrial', 85);
    this.addSeg('IN_W', 'IN_SW', 16, 'asphalt', 'industrial', 85);
    this.addSeg('IN_SW', 'IN_SE', 18, 'asphalt', 'industrial', 95);
    this.addSeg('IN_SE', 'IN_E', 16, 'asphalt', 'industrial', 85);

    // 3. Coastal Highway (south & west sweeping ocean road)
    this.addNode('CO_E', 120, 2, 340, 'coastal');
    this.addNode('CO_SE', 280, 2, 350, 'coastal');
    this.addNode('CO_S', -40, 2.5, 360, 'coastal');
    this.addNode('CO_SW', -260, 3.5, 340, 'coastal');
    this.addNode('CO_W1', -460, 4.0, 240, 'coastal');
    this.addNode('CO_W2', -490, 4.5, 60, 'coastal');
    this.addNode('CO_W3', -390, 3.5, -60, 'coastal');

    this.addSeg('DT_SE', 'CO_E', 18, 'highway', 'coastal', 120);
    this.addSeg('IN_SW', 'CO_SE', 16, 'highway', 'coastal', 110);
    this.addSeg('CO_SE', 'CO_E', 18, 'highway', 'coastal', 130);
    this.addSeg('DT_S', 'CO_S', 18, 'highway', 'coastal', 120);
    this.addSeg('CO_E', 'CO_S', 20, 'highway', 'coastal', 140);
    this.addSeg('CO_S', 'CO_SW', 20, 'bridge', 'coastal', 145);
    this.addSeg('DT_SW', 'CO_SW', 16, 'highway', 'coastal', 115);
    this.addSeg('CO_SW', 'CO_W1', 18, 'highway', 'coastal', 135);
    this.addSeg('CO_W1', 'CO_W2', 18, 'highway', 'coastal', 135);
    this.addSeg('CO_W2', 'CO_W3', 18, 'highway', 'coastal', 125);
    this.addSeg('CO_W3', 'DT_W', 16, 'highway', 'coastal', 105);

    // 4. Mountain Roads (north: rising elevation up to y = 26)
    this.addNode('MT_BASE_W', -120, 4, -260, 'mountain');
    this.addNode('MT_BASE_E', 120, 4, -260, 'mountain');
    this.addNode('MT_MID_W', -20, 12, -360, 'mountain');
    this.addNode('MT_MID_E', 210, 10, -340, 'mountain');
    this.addNode('MT_PEAK', 90, 22, -490, 'mountain');
    this.addNode('MT_HP1', 260, 17, -470, 'mountain');
    this.addNode('MT_HP2', -110, 18, -460, 'mountain');

    this.addSeg('DT_NW', 'MT_BASE_W', 15, 'asphalt', 'mountain', 85);
    this.addSeg('DT_NE', 'MT_BASE_E', 15, 'asphalt', 'mountain', 85);
    this.addSeg('MT_BASE_W', 'MT_MID_W', 14, 'asphalt', 'mountain', 70, false);
    this.addSeg('MT_BASE_E', 'MT_MID_E', 14, 'asphalt', 'mountain', 70, false);
    this.addSeg('MT_MID_W', 'MT_MID_E', 13, 'asphalt', 'mountain', 65, false);
    this.addSeg('MT_MID_E', 'MT_HP1', 13, 'asphalt', 'mountain', 65, false);
    this.addSeg('MT_HP1', 'MT_PEAK', 13, 'asphalt', 'mountain', 60, false);
    this.addSeg('MT_PEAK', 'MT_HP2', 13, 'asphalt', 'mountain', 60, false);
    this.addSeg('MT_HP2', 'MT_MID_W', 13, 'asphalt', 'mountain', 65, false);
    this.addSeg('IN_NW', 'MT_BASE_E', 14, 'asphalt', 'mountain', 85, false);

    // 5. Countryside & Rally Dirt Roads (northwest)
    this.addNode('CS_S', -280, 1.5, -160, 'countryside');
    this.addNode('CS_W', -470, 2.5, -240, 'countryside');
    this.addNode('CS_NW', -430, 5.5, -410, 'countryside');
    this.addNode('CS_N', -240, 7.0, -370, 'countryside');
    this.addNode('CS_C', -320, 3.0, -280, 'countryside');

    this.addSeg('CO_W3', 'CS_S', 14, 'asphalt', 'countryside', 90, false);
    this.addSeg('DT_NW', 'CS_S', 14, 'asphalt', 'countryside', 90, false);
    this.addSeg('CS_S', 'CS_W', 13, 'dirt', 'countryside', 85, false);
    this.addSeg('CS_W', 'CS_NW', 13, 'dirt', 'countryside', 80, false);
    this.addSeg('CS_NW', 'CS_N', 13, 'dirt', 'countryside', 80, false);
    this.addSeg('CS_N', 'MT_BASE_W', 13, 'dirt', 'countryside', 80, false);
    this.addSeg('CS_N', 'MT_HP2', 12, 'dirt', 'countryside', 70, false);
    this.addSeg('CS_S', 'CS_C', 12, 'dirt', 'countryside', 80, false);
    this.addSeg('CS_C', 'CS_N', 12, 'dirt', 'countryside', 80, false);
    this.addSeg('CS_C', 'CS_W', 12, 'dirt', 'countryside', 80, false);

    // Garage hubs across map
    this.garages.push(
      { id: 'garage-downtown', name: 'Apex Central Garage', region: 'downtown', x: 58, z: 22, y: 0 },
      { id: 'garage-industrial', name: 'Harbor Foundry Bay', region: 'industrial', x: 405, z: 102, y: 0 },
      { id: 'garage-coastal', name: 'Pacific Ridge Workshop', region: 'coastal', x: -245, z: 318, y: 3.5 }
    );
  }

  public getRegionAt(x: number, z: number): RegionId {
    if (x > 210 && z > -200 && z < 290) return 'industrial';
    if (z < -200 && x > -200) return 'mountain';
    if (z < -120 && x <= -200) return 'countryside';
    if (z > 200 || x < -260) return 'coastal';
    return 'downtown';
  }

  /**
   * Returns distance from (x, z) to nearest road centerline, plus interpolated elevation & surface.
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
      if (edge < bestEdge || (bestEdge <= 0 && d < bestDist)) {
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
    const w = 1 - smoothstep(2, 24, q.edgeDist);
    return { y: q.y, weight: w };
  }
}
