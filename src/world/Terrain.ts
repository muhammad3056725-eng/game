import { clamp, fbm2D, lerp, smoothstep } from '../utils/MathUtils';
import { RoadNetwork } from './RoadNetwork';

const GRID_RES = 512;
const GRID_MIN = -1700;
const GRID_MAX = 1700;
const GRID_SPAN = GRID_MAX - GRID_MIN;
const GRID_STEP = GRID_SPAN / (GRID_RES - 1);

export class TerrainSystem {
  private readonly roads: RoadNetwork;
  private readonly noiseGrid: Float32Array;

  constructor(roads: RoadNetwork) {
    this.roads = roads;
    this.noiseGrid = new Float32Array(GRID_RES * GRID_RES);
    this.bakeNoiseGrid();
  }

  private computeAnalyticalNoise(x: number, z: number): number {
    // Domain-warped organic geological shaping
    const warpX = fbm2D(x * 0.0016 + 3.1, z * 0.0016 - 1.7, 2) * 85;
    const warpZ = fbm2D(x * 0.0016 - 5.4, z * 0.0016 + 4.2, 2) * 85;
    const wx = x + warpX;
    const wz = z + warpZ;

    // 1. Sculpted Southern Golden Bay & Western Ocean Coastline
    const coveShape = Math.sin(x * 0.0042) * 58 + Math.cos(x * 0.009) * 24;
    const southCoast = smoothstep(690, 860, wz + coveShape);
    const westCoast = smoothstep(-1150, -1340, wx + Math.cos(z * 0.0045) * 45);
    const oceanFactor = Math.max(southCoast, westCoast);

    // Cape Beacon rocky lighthouse headland overlooking Golden Bay (x=540, z=810)
    const lhBluff = (1 - smoothstep(22, 85, Math.hypot(x - 540, z - 810))) * 9.5;

    // 2. North Alpine Massif & Glaciated Ridges (peaks up to ~74m)
    const mountainFactor = smoothstep(-340, -980, wz) * (1 - smoothstep(480, 920, Math.abs(wx - 160)));
    const macro = fbm2D(wx * 0.0028 + 10, wz * 0.0028 - 7, 4);
    const ridgeNoise = 1.0 - Math.abs(fbm2D(wx * 0.0048 - 4, wz * 0.0048 + 12, 3) * 2.0 - 1.0);
    const sharpPeaks = Math.pow(ridgeNoise, 1.5);
    const valleyCarve = smoothstep(0.28, 0.72, Math.abs(Math.sin(wx * 0.0065 + wz * 0.0038)));

    // 3. Northwest Red-Rock Canyon & Terraced Sandstone Mesas (x < -560, z < -460)
    const mesaZone = smoothstep(-480, -820, wx) * smoothstep(-360, -760, wz);
    const mesaNoise = fbm2D(wx * 0.0034 - 11, wz * 0.0034 + 19, 3);
    // Terraced step plateau profile
    const rawMesa = smoothstep(0.46, 0.62, mesaNoise) * 18 + smoothstep(0.68, 0.78, mesaNoise) * 10;

    // 4. Rolling Countryside Hills & Vineyard Slopes
    const countryFactor = smoothstep(-280, -760, wx) * (1 - smoothstep(220, 560, wz));
    const rollingHills = fbm2D(wx * 0.0034 + 21, wz * 0.0034 - 14, 3);

    // 5. Coastal Headland Bluffs & Sea Cliffs inland of Golden Bay
    const coastalBluff =
      smoothstep(380, 580, wz) * (1 - smoothstep(610, 740, wz)) * smoothstep(0.42, 0.84, macro);

    let h = 0;
    h += mountainFactor * (14 + macro * 34 + sharpPeaks * 34 * valleyCarve);
    h += mesaZone * (rawMesa + macro * 6.0);
    h += countryFactor * (rollingHills * 13.5 - 1.4);
    h += coastalBluff * 13.0 + lhBluff;
    h += (macro - 0.45) * 3.5;

    // 6. Keep Downtown metropolitan plaza & East Freight Terminal flat
    const cityFlat = 1 - smoothstep(245, 390, Math.max(Math.abs(x), Math.abs(z)));
    const indFlat = 1 - smoothstep(280, 440, Math.hypot(x - 860, z - 110));
    h *= 1 - Math.max(cityFlat, indFlat);

    // 7. Sinuous Canyon River Gorge flowing from North Reservoir (z=-830) south to Golden Bay!
    const riverCenterX = 500 + Math.sin(z * 0.0044) * 90 + Math.cos(z * 0.0019) * 35;
    const riverDist = Math.abs(x - riverCenterX);
    const northReach = smoothstep(-820, -680, z);
    // Downstream of dam (z > -820), carve deep canyon river channel down below ocean surface (-4.2m)
    const riverCut = northReach * (1 - smoothstep(26, 62, riverDist));
    // Upstream reservoir lake behind Hydroelectric Dam (z in -1060..-840, x near 490)
    const reservoirDist = Math.hypot((x - 500) * 0.72, z + 950);
    const reservoirCut = 1 - smoothstep(95, 165, reservoirDist);

    // 8. Harbor deepwater shipping basin on far east edge (x > 1060, z > 220)
    const dockBasin = smoothstep(1040, 1180, x) * smoothstep(220, 340, z);

    const waterCut = Math.max(oceanFactor, dockBasin, riverCut * 0.96, reservoirCut * 0.92);
    h = lerp(h, -4.6, waterCut);
    return h;
  }

  private bakeNoiseGrid(): void {
    for (let gz = 0; gz < GRID_RES; gz++) {
      const z = GRID_MIN + gz * GRID_STEP;
      const rowOffset = gz * GRID_RES;
      for (let gx = 0; gx < GRID_RES; gx++) {
        const x = GRID_MIN + gx * GRID_STEP;
        this.noiseGrid[rowOffset + gx] = this.computeAnalyticalNoise(x, z);
      }
    }
  }

  public getBaseNoiseHeight(x: number, z: number): number {
    const fx = clamp((x - GRID_MIN) / GRID_STEP, 0, GRID_RES - 1.001);
    const fz = clamp((z - GRID_MIN) / GRID_STEP, 0, GRID_RES - 1.001);
    const ix = Math.floor(fx);
    const iz = Math.floor(fz);
    const tx = fx - ix;
    const tz = fz - iz;
    const idx = iz * GRID_RES + ix;

    const h00 = this.noiseGrid[idx];
    const h10 = this.noiseGrid[idx + 1];
    const h01 = this.noiseGrid[idx + GRID_RES];
    const h11 = this.noiseGrid[idx + GRID_RES + 1];

    const h0 = h00 + (h10 - h00) * tx;
    const h1 = h01 + (h11 - h01) * tx;
    return h0 + (h1 - h0) * tz;
  }

  public getHeightAt(x: number, z: number): number {
    const base = this.getBaseNoiseHeight(x, z);
    const road = this.roads.getRoadElevationBlend(x, z);
    if (road.weight >= 0.999) {
      return road.y;
    }
    if (road.weight <= 0.001) {
      return base;
    }
    return lerp(base, road.y, road.weight);
  }

  public getNormalAt(x: number, z: number): { nx: number; ny: number; nz: number } {
    const e = 2.0;
    const hl = this.getHeightAt(x - e, z);
    const hr = this.getHeightAt(x + e, z);
    const hd = this.getHeightAt(x, z - e);
    const hu = this.getHeightAt(x, z + e);
    const nx = hl - hr;
    const ny = 2 * e;
    const nz = hd - hu;
    const len = Math.hypot(nx, ny, nz) || 1;
    return { nx: nx / len, ny: ny / len, nz: nz / len };
  }
}
