import { fbm2D, lerp, smoothstep } from '../utils/MathUtils';
import { RoadNetwork } from './RoadNetwork';

export class TerrainSystem {
  private readonly roads: RoadNetwork;

  constructor(roads: RoadNetwork) {
    this.roads = roads;
  }

  public getBaseNoiseHeight(x: number, z: number): number {
    // Coastal ocean drop-off on south & far west
    const southCoast = smoothstep(320, 440, z);
    const westCoast = smoothstep(-460, -580, x);
    const oceanFactor = Math.max(southCoast, westCoast);

    // Mountain alpine rise on north side
    const mountainFactor = smoothstep(-160, -490, z) * (1 - smoothstep(260, 420, Math.abs(x - 80)));

    // Countryside gentle hills
    const countryFactor = smoothstep(-120, -340, x) * smoothstep(-100, -300, z);

    const n = fbm2D(x * 0.0045 + 10, z * 0.0045 - 7, 3);
    const ridge = fbm2D(x * 0.009 - 4, z * 0.009 + 12, 2);

    let h = 0;
    h += mountainFactor * (14 + n * 28 + ridge * 12);
    h += countryFactor * (n * 6.5);
    h += (n - 0.45) * 1.2;

    // Flat downtown & industrial pads
    const cityFlat = 1 - smoothstep(130, 210, Math.max(Math.abs(x), Math.abs(z)));
    const indFlat = 1 - smoothstep(140, 220, Math.hypot(x - 410, z - 80));
    h *= 1 - Math.max(cityFlat, indFlat);

    // Carve ocean bed smoothly
    h = lerp(h, -4.5, oceanFactor);
    return h;
  }

  public getHeightAt(x: number, z: number): number {
    const base = this.getBaseNoiseHeight(x, z);
    const road = this.roads.getRoadElevationBlend(x, z);
    if (road.weight >= 0.999) {
      return road.y;
    }
    return lerp(base, road.y, road.weight);
  }

  public getNormalAt(x: number, z: number): { nx: number; ny: number; nz: number } {
    const e = 1.8;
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
