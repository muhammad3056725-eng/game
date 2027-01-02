import assert from 'node:assert/strict';
import { validateAndMigrateProfile } from './PlayerProfile';
import { getVehicleSpec, resolveVehicleId, VEHICLE_REGISTRY } from '../vehicles/VehicleRegistry';

// 1. Legacy alias resolution
assert.equal(resolveVehicleId('diablo-countach'), 'vespera-wedge');
assert.equal(resolveVehicleId('chiron-veyra'), 'veyra-tempest');
assert.equal(resolveVehicleId('apex-valkyrie'), 'apex-valkyrie');

// 2. getVehicleSpec resolves renamed cars transparently
assert.equal(getVehicleSpec('diablo-countach').name, 'Vespera Wedge');
assert.equal(getVehicleSpec('chiron-veyra').name, 'Veyra Tempest');

// 3. No deprecated real-brand names remain in active registry
for (const car of VEHICLE_REGISTRY) {
  assert.ok(!/diablo\s*countach/i.test(car.name), `Unexpected legacy name: ${car.name}`);
  assert.ok(!/chiron\s*veyra/i.test(car.name), `Unexpected legacy name: ${car.name}`);
}

// 4. Save migration preserves owned vehicles, active vehicle, paint, upgrades, and unlocked parts
const legacySave = {
  version: 1,
  credits: 120000,
  xp: 5000,
  activeVehicleId: 'chiron-veyra',
  ownedVehicles: ['apex-valkyrie', 'diablo-countach', 'chiron-veyra'],
  customizations: {
    'diablo-countach': {
      paintColor: '#11aa22',
      paintFinish: 'pearl',
      spoilerStyle: 3,
      upgrades: { engine: 4, turbo: 3, tires: 2, brakes: 2, suspension: 1, nitro: 3, weight: 2 },
    },
    'chiron-veyra': {
      paintColor: '#0055ff',
      paintFinish: 'metallic',
      spoilerStyle: 1,
      upgrades: { engine: 5, turbo: 5, tires: 4, brakes: 4, suspension: 3, nitro: 5, weight: 4 },
    },
  },
  unlockedParts: {
    'diablo-countach': { spoilers: [0, 2, 3], bodyKits: [0, 1], rimStyles: [0, 2] },
  },
};

const migrated = validateAndMigrateProfile(legacySave);
assert.equal(migrated.activeVehicleId, 'veyra-tempest');
assert.ok(migrated.ownedVehicles.includes('vespera-wedge'));
assert.ok(migrated.ownedVehicles.includes('veyra-tempest'));
assert.ok(!migrated.ownedVehicles.includes('diablo-countach'));
assert.ok(!migrated.ownedVehicles.includes('chiron-veyra'));
assert.equal(migrated.customizations['vespera-wedge'].paintColor, '#11aa22');
assert.equal(migrated.customizations['vespera-wedge'].paintFinish, 'pearl');
assert.equal(migrated.customizations['veyra-tempest'].upgrades.engine, 3); // clamped to game max level
assert.deepEqual(migrated.unlockedParts?.['vespera-wedge']?.spoilers, [0, 2, 3]);

console.log('All 4 save-migration & naming-compliance checks passed.');
