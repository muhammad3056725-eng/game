import { clamp, fbm2D, lerp, smoothstep } from '../utils/MathUtils';
import { MapId } from '../game/types';
import { RoadNetwork } from './RoadNetwork';

const GRID_RES = 512;
const GRID_MIN = -2100;
const GRID_MAX = 2100;
const GRID_SPAN = GRID_MAX - GRID_MIN;
const GRID_STEP = GRID_SPAN / (GRID_RES - 1);

export class TerrainSystem {
  public readonly mapId: MapId;
  private readonly roads: RoadNetwork;
  private readonly noiseGrid: Float32Array;

  constructor(roads: RoadNetwork, mapId: MapId = 'apex-bay') {
    this.roads = roads;
    this.mapId = mapId;
    this.noiseGrid = new Float32Array(GRID_RES * GRID_RES);
    this.bakeNoiseGrid();
  }

  private computePassoSeraHeight(x: number, z: number): number {
    // Domain-warped alpine massif surrounding a glacial valley & southern alpine lake
    const warpX = fbm2D(x * 0.0018 + 2.4, z * 0.0018 - 3.1, 2) * 95;
    const warpZ = fbm2D(x * 0.0018 - 4.7, z * 0.0018 + 1.9, 2) * 95;
    const wx = x + warpX;
    const wz = z + warpZ;

    // Dramatic glaciated amphitheater rising north, west, and east
    const distFromValley = Math.hypot(wx * 0.85, (wz - 360) * 0.72);
    const amphitheater = smoothstep(260, 1080, distFromValley);
    const northMassif = smoothstep(180, -960, wz);

    const macro = fbm2D(wx * 0.0024 + 8.1, wz * 0.0024 - 5.2, 4);
    const ridge1 = 1.0 - Math.abs(fbm2D(wx * 0.0042 - 3.0, wz * 0.0042 + 9.0, 3) * 2.0 - 1.0);
    const ridge2 = 1.0 - Math.abs(fbm2D(wx * 0.0108 + 1.7, wz * 0.0108 - 4.3, 3) * 2.0 - 1.0);
    const sharpPeaks = Math.pow(ridge1, 1.75) * 0.85 + Math.pow(ridge2, 2.1) * 0.38;

    let h = 3.0 + (macro - 0.35) * 6.0;
    h += Math.max(amphitheater * 0.88, northMassif) * (16 + macro * 34 + sharpPeaks * 48);

    // Sinuous glacial river gorge cutting north-south around x=220
    const riverX = 220 + Math.sin(z * 0.0052) * 65;
    const riverCut = smoothstep(-760, -280, z) * (1 - smoothstep(24, 58, Math.abs(x - riverX)));

    // Southern alpine lake (z > 960)
    const southLake = smoothstep(880, 1080, wz + Math.sin(x * 0.004) * 55);
    const waterCut = Math.max(riverCut * 0.94, southLake);
    h = lerp(h, -4.4, waterCut);

    // Keep immediate spawn valley terrace smooth
    const valleyPad = 1 - smoothstep(90, 210, Math.hypot(x, z - 420));
    h = lerp(h, 4.0, valleyPad);
    return h;
  }

  private computeSunscorchCanyonHeight(x: number, z: number): number {
    // Domain-warped red-rock sandstone mesas, dry gorge & sweeping golden dunes
    const warpX = fbm2D(x * 0.0015 + 7.2, z * 0.0015 - 2.8, 2) * 75;
    const warpZ = fbm2D(x * 0.0015 - 3.9, z * 0.0015 + 6.1, 2) * 75;
    const wx = x + warpX;
    const wz = z + warpZ;

    // Stepped sandstone mesa plateaus across the map
    const mesaNoise = fbm2D(wx * 0.0027 + 14.0, wz * 0.0027 - 11.0, 3);
    const terrace1 = smoothstep(0.42, 0.50, mesaNoise) * 18.0;
    const terrace2 = smoothstep(0.58, 0.65, mesaNoise) * 19.0;
    const terrace3 = smoothstep(0.73, 0.79, mesaNoise) * 17.0;
    const mesaHeight = terrace1 + terrace2 + terrace3;

    // sweeping wind-carved sand dunes in south & outer basins
    const duneWaves =
      Math.sin(wx * 0.0095 + wz * 0.0055) * 4.8 +
      Math.cos(wx * 0.0052 - wz * 0.011) * 3.2;
    const microRipple = (fbm2D(wx * 0.006, wz * 0.006, 2) - 0.5) * 3.5;

    // Central canyon floor cut along x=0 so the highway sprints through towering cliffs
    const canyonX = Math.sin(z * 0.0038) * 68;
    const canyonFloor = 1 - smoothstep(42, 130, Math.abs(x - canyonX));
    const canyonSpan = 1 - smoothstep(520, 960, Math.abs(z + 120));
    const canyonMask = canyonFloor * canyonSpan;

    let h = 4.0 + duneWaves + microRipple + mesaHeight * (1 - canyonMask * 0.92);

    // Outer perimeter canyon rim walls framing the horizon
    const rimDist = Math.max(Math.abs(x), Math.abs(z));
    const rim = smoothstep(960, 1280, rimDist);
    h += rim * (24 + mesaNoise * 32);

    // Flat spawn apron around (0, 480)
    const spawnPad = 1 - smoothstep(85, 195, Math.hypot(x, z - 480));
    h = lerp(h, 4.0, spawnPad);
    return h;
  }

  private computeAnalyticalNoise(x: number, z: number): number {
    if (this.mapId === 'passo-sera') return this.computePassoSeraHeight(x, z);
    if (this.mapId === 'sunscorch-canyon') return this.computeSunscorchCanyonHeight(x, z);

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
    const ridgeDetail = 1.0 - Math.abs(fbm2D(wx * 0.0115 + 2.3, wz * 0.0115 - 6.1, 3) * 2.0 - 1.0);
    const sharpPeaks = Math.pow(ridgeNoise, 1.85) * 0.8 + Math.pow(ridgeDetail, 2.0) * 0.35;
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

    // 7b. Extended NW Desert Dunes & Sandstone Canyon (x < -1050, z < -1000)
    const desertZone = smoothstep(-980, -1300, wx) * smoothstep(-920, -1240, wz);
    const duneWaves = Math.sin(wx * 0.011 + wz * 0.007) * 5.5 + Math.cos(wx * 0.006 - wz * 0.012) * 3.8;
    const canyonMesa = smoothstep(0.52, 0.7, fbm2D(wx * 0.0029 + 17, wz * 0.0029 - 9, 3)) * 22;
    h += desertZone * (duneWaves + canyonMesa);

    // 7c. Extended NE Futuristic Megastructure Plateau (x > 1000, z < -1000)
    const futZone = smoothstep(920, 1200, x) * smoothstep(-920, -1200, z);
    h = lerp(h, 12.0, futZone * 0.92);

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
