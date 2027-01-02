import { MAP_LIST } from '../game/GameConfig';
import { RoadNetwork } from './RoadNetwork';
import { TerrainSystem } from './Terrain';

function assert(cond: boolean, msg: string): void {
  if (!cond) throw new Error(`FAIL: ${msg}`);
}

for (const def of MAP_LIST) {
  assert(def.halfSize >= 1000, `${def.id} must be at least 2x2 km`);
  const roads = new RoadNetwork(def.id);
  const terrain = new TerrainSystem(roads, def.id);
  let minH = Infinity;
  let maxH = -Infinity;
  let nans = 0;

  for (let x = -def.halfSize; x <= def.halfSize; x += 64) {
    for (let z = -def.halfSize; z <= def.halfSize; z += 64) {
      const h = terrain.getHeightAt(x, z);
      if (!Number.isFinite(h)) nans++;
      else {
        if (h < minH) minH = h;
        if (h > maxH) maxH = h;
      }
    }
  }

  const spawnH = terrain.getHeightAt(def.spawnX, def.spawnZ);
  console.log(
    `ok - ${def.id} (${def.sizeLabel}): nodes=${roads.nodes.size} segs=${roads.segments.length} garages=${roads.garages.length} h=[${minH.toFixed(1)}m..${maxH.toFixed(1)}m] spawnY=${spawnH.toFixed(1)}m`
  );
  assert(nans === 0, `${def.id} produced ${nans} NaN height values`);
  assert(roads.segments.length >= 15, `${def.id} needs >=15 road segments`);
  assert(roads.garages.length >= 2, `${def.id} needs >=2 garages`);
  assert(Number.isFinite(spawnH), `${def.id} spawn height is not finite`);
}

console.log(`All ${MAP_LIST.length} multi-map checks passed.`);
