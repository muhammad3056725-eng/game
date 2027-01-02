import assert from 'node:assert/strict';
import { selectVehicleLod } from './VehicleLodManager';

// 1. Player always stays at lod0 regardless of distance or quality tier
assert.equal(selectVehicleLod(500, true, 'low'), 'lod0');
assert.equal(selectVehicleLod(250, true, 'medium'), 'lod0');
assert.equal(selectVehicleLod(999, true, 'high'), 'lod0');

// 2. Rival transitions respect quality thresholds
assert.equal(selectVehicleLod(15, false, 'high'), 'lod0');
assert.equal(selectVehicleLod(60, false, 'high'), 'lod1');
assert.equal(selectVehicleLod(150, false, 'high'), 'lod2');

assert.equal(selectVehicleLod(10, false, 'low'), 'lod1'); // low never puts rivals on lod0
assert.equal(selectVehicleLod(70, false, 'low'), 'lod2');

// 3. Hysteresis prevents popping right on the boundary
assert.equal(selectVehicleLod(43, false, 'high', 'lod0'), 'lod0');
assert.equal(selectVehicleLod(47, false, 'high', 'lod0'), 'lod1');
assert.equal(selectVehicleLod(37, false, 'high', 'lod1'), 'lod1');
assert.equal(selectVehicleLod(33, false, 'high', 'lod1'), 'lod0');

// 4. NaN / negative distance handled safely
assert.equal(selectVehicleLod(NaN, false, 'high'), 'lod0');
assert.equal(selectVehicleLod(-10, false, 'low'), 'lod1');

console.log('All 4 vehicle LOD selection & hysteresis checks passed.');
