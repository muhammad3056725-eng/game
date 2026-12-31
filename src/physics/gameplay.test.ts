/**
 * Gameplay physics/input/camera regression tests (no test runner in repo).
 * Run: ./node_modules/.bin/tsx src/physics/gameplay.test.ts
 * Exits non-zero (throws) on the first failed check.
 */
import * as THREE from 'three';
import { ChaseCamera } from '../camera/ChaseCamera';
import { GamepadInput } from '../input/GamepadInput';
import { TouchInput } from '../input/TouchInput';
import { computeEffectiveSpec } from '../vehicles/VehicleConfig';
import { emptyVehicleInput, VehicleControlInput } from '../vehicles/VehicleController';
import { RacingAI } from '../ai/RacingAI';
import { VehicleDamage } from '../vehicles/VehicleDamage';
import { VEHICLE_REGISTRY } from '../vehicles/VehicleRegistry';
import { CollisionSystem } from './CollisionSystem';
import { PhysicsWorld } from './PhysicsWorld';
import { VehiclePhysicsBody } from './VehiclePhysics';
import { QUALITY_PROFILES } from '../game/GameConfig';
import { AdaptiveQualityGovernor } from '../utils/DeviceTier';

let passed = 0;
function check(name: string, cond: boolean, detail = ''): void {
  if (!cond) throw new Error(`FAIL: ${name} ${detail}`);
  passed++;
  console.log(`ok - ${name}`);
}

const spec = computeEffectiveSpec(VEHICLE_REGISTRY[0], {
  engine: 0, suspension: 0, brakes: 0, tires: 0, transmission: 0,
});
const DT = 1 / 60;
function run(body: VehiclePhysicsBody, input: VehicleControlInput, n: number): void {
  for (let i = 0; i < n; i++) {
    body.step(DT, input, 'arcade', 1, 'asphalt', false, false, 0, 0, 0);
  }
}
const inp = (p: Partial<VehicleControlInput>): VehicleControlInput => ({ ...emptyVehicleInput(), ...p });

// Brake-throttle override: full brake + full gas from standstill must not launch.
{
  const b = new VehiclePhysicsBody(spec);
  run(b, inp({ throttle: 1, brake: 1 }), 120);
  check('brake+gas holds still', Math.abs(b.forwardSpeed) < 0.05 && Math.abs(b.z) < 0.05,
    `speed=${b.forwardSpeed} z=${b.z}`);
  // And braking from speed with gas held still stops the car.
  const c = new VehiclePhysicsBody(spec);
  c.vz = 25;
  run(c, inp({ throttle: 1, brake: 1 }), 240);
  check('brake+gas stops from speed', Math.abs(c.forwardSpeed) < 0.5, `speed=${c.forwardSpeed}`);
}

// NaN / dt-spike robustness.
{
  const b = new VehiclePhysicsBody(spec);
  run(b, inp({ throttle: NaN, steer: NaN }), 30);
  check('NaN input does not poison body', [b.x, b.z, b.vx, b.vz, b.rpm].every(Number.isFinite));
  b.step(NaN, inp({ throttle: 1 }), 'arcade', 1, 'asphalt', false, false, 0, 0, 0);
  b.step(-1, inp({ throttle: 1 }), 'arcade', 1, 'asphalt', false, false, NaN, NaN, NaN);
  check('NaN/negative dt ignored', [b.x, b.z, b.rpm].every(Number.isFinite));
  const c = new VehiclePhysicsBody(spec);
  c.vz = 20;
  for (let i = 0; i < 20; i++) {
    c.step(0.25, inp({ throttle: 1, steer: 1 }), 'arcade', 1, 'asphalt', false, false, 0, 0, 0,
      [0.1, -0.1, 0.1, -0.1]);
  }
  check('dt spike bounded', Math.hypot(c.x, c.z) < 60 && c.suspCompressions.every(Number.isFinite),
    `pos=${c.x},${c.z}`);
}

// Low-speed steering: full lock at parking speed must actually rotate the car,
// and reversing with left steer must yaw the nose right (negative).
{
  const b = new VehiclePhysicsBody(spec);
  b.vz = 2;
  // Maintain ~2 m/s by resetting velocity along heading each step is complex;
  // instead measure yaw rate over the first second while throttle builds speed.
  run(b, inp({ throttle: 0.3, steer: 1 }), 60);
  check('low-speed full-lock turn rotates', b.yaw > 0.18, `yaw=${b.yaw.toFixed(3)} speed=${b.forwardSpeed.toFixed(2)}`);

  const r = new VehiclePhysicsBody(spec);
  r.gear = -1;
  r.vz = -3;
  run(r, inp({ brake: 1, steer: 1 }), 60);
  check('reverse + left steer yaws negative', r.yaw < -0.05, `yaw=${r.yaw.toFixed(3)} fwd=${r.forwardSpeed.toFixed(2)}`);
}

// Reverse engagement: brake from forward stops without reversing; release +
// press again engages reverse.
{
  const b = new VehiclePhysicsBody(spec);
  b.vz = 12;
  run(b, inp({ brake: 1 }), 300);
  check('braking to stop does not auto-reverse', b.gear !== -1 && b.forwardSpeed >= -0.05,
    `gear=${b.gear} fwd=${b.forwardSpeed.toFixed(2)}`);
  run(b, inp({}), 30); // release
  run(b, inp({ brake: 1 }), 120);
  check('release + brake again reverses', b.gear === -1 && b.forwardSpeed < -1,
    `gear=${b.gear} fwd=${b.forwardSpeed.toFixed(2)}`);
}

// Nitro latch: near-empty tank must not micro-pulse; it refills, then boosts.
{
  const b = new VehiclePhysicsBody(spec);
  b.vz = 30;
  b.nitro = 0.05;
  let transitions = 0;
  let was = false;
  for (let i = 0; i < 600; i++) {
    b.step(DT, inp({ throttle: 1, nitro: true }), 'arcade', 1, 'asphalt', false, false, 0, 0, 0);
    if (b.nitroActive && !was) transitions++;
    was = b.nitroActive;
  }
  check('nitro does not micro-pulse at empty', transitions <= 3, `boost bursts=${transitions}`);
}

// CollisionSystem: margin blocking across a grid-cell boundary; bad geometry.
{
  const cs = new CollisionSystem();
  cs.addStaticBox({ id: 'w', minX: 30, maxX: 39.9, minZ: 0, maxZ: 10, kind: 'b' });
  check('isPointBlocked across cell boundary', cs.isPointBlocked(40.5, 5, 1.1));
  cs.addStaticBox({ id: 'bad', minX: NaN, maxX: Infinity, minZ: 0, maxZ: 1, kind: 'b' });
  check('non-finite box rejected', cs.resolveCircleVsStatic(0, 0, 1, 0) === null);
}

// PhysicsWorld capsule: nose must collide before sinking into a wall, and a
// fast car must not tunnel through a thin wall in one step.
{
  const roads = {
    queryClosestRoad: () => ({ edgeDist: 10, y: 0, surface: 'asphalt' as const }),
  };
  const terrain = {
    getHeightAt: () => 0,
    getNormalAt: () => ({ nx: 0, ny: 1, nz: 0 }),
  };
  const cs = new CollisionSystem();
  cs.addStaticBox({ id: 'wall', minX: -5, maxX: 5, minZ: 10, maxZ: 10.4, kind: 'building' });
  const world = new PhysicsWorld(cs, roads as never, terrain as never);

  const b = new VehiclePhysicsBody(spec, 0, 0, 8.5, 0); // nose already past wall face
  const res = world.stepVehicle(b, DT, inp({}), 'arcade', 1, false);
  check('capsule nose collides with wall', res.hitStatic && b.z + spec.length / 2 <= 10.05,
    `z=${b.z.toFixed(2)} nose=${(b.z + spec.length / 2).toFixed(2)}`);

  const fast = new VehiclePhysicsBody(spec, 0, 0, 0, 0);
  fast.vz = 72; // 259 km/h, one 1/60 step = 1.2 m
  for (let i = 0; i < 30; i++) {
    world.stepVehicle(fast, DT, inp({ throttle: 1 }), 'arcade', 1, false);
  }
  check('fast car does not tunnel thin wall', fast.z + spec.length / 2 <= 10.6,
    `z=${fast.z.toFixed(2)} vz=${fast.vz.toFixed(2)}`);

  // Vehicle pair: exact overlap separates; nose-to-tail uses capsule length.
  const a = new VehiclePhysicsBody(spec, 0, 0, 0, 0);
  const c = new VehiclePhysicsBody(spec, 0, 0, 0, 0);
  world.resolveVehiclePair(a, c);
  check('exact-overlap pair separates', Math.hypot(c.x - a.x, c.z - a.z) > 0.5,
    `dist=${Math.hypot(c.x - a.x, c.z - a.z).toFixed(2)}`);
  const d = new VehiclePhysicsBody(spec, 0, 0, spec.length - 0.4, 0); // bumpers overlapping
  const e = new VehiclePhysicsBody(spec, 0, 0, 0, 0);
  e.vz = 10;
  const impact = world.resolveVehiclePair(e, d);
  check('nose-to-tail pair collides', impact > 0, `impact=${impact}`);
}

// Touch multitouch counting + duplicate release coalescing + reset.
{
  const t = new TouchInput();
  t.throttle = true; // finger 1
  t.throttle = true; // finger 2 on same button
  t.throttle = false; // finger 2 lifts
  t.throttle = false; // its lostpointercapture (same tick, coalesced)
  check('second finger lifting keeps throttle', t.throttle);
  t.shiftUpQueued = true;
  t.reset();
  check('touch reset clears controls and queued shift', !t.throttle && !t.shiftUpQueued);
}

// Gamepad: nitro/shift buttons, edge trigger, deadzone rescale, NaN axis.
{
  const buttons = Array.from({ length: 16 }, () => ({ pressed: false, value: 0 }));
  buttons[2].pressed = true; // X nitro
  buttons[5].pressed = true; // RB shift up
  buttons[7].value = 0.8;
  const pad = { connected: true, axes: [0.54, 0], buttons };
  Object.defineProperty(globalThis, 'navigator', { value: { getGamepads: () => [pad] }, configurable: true });
  const gp = new GamepadInput();
  const s1 = gp.poll();
  check('gamepad nitro + shift + throttle', s1.nitro && s1.shiftUp && s1.throttle === 0.8);
  check('gamepad steer sign/rescale', s1.steer < -0.49 && s1.steer > -0.51, `steer=${s1.steer}`);
  const s2 = gp.poll();
  check('gamepad shift is edge-triggered', !s2.shiftUp);
  pad.axes[0] = NaN;
  check('gamepad NaN axis safe', gp.poll().steer === 0);
  Object.defineProperty(globalThis, 'navigator', { value: {}, configurable: true });
}

// Camera: NaN dt must not poison chase camera; wall pull-in is not undone
// by the minimum-distance tether.
{
  const cs = new CollisionSystem();
  cs.addStaticBox({ id: 'wall', minX: -5, maxX: 5, minZ: -6.4, maxZ: -5.6, kind: 'building' });
  const body = new VehiclePhysicsBody(spec, 0, 0, 0, 0);
  const cam = new THREE.PerspectiveCamera(62, 1.6, 0.25, 3200);
  const chase = new ChaseCamera();
  chase.reset(body);
  chase.update(cam, body, cs, NaN, true, () => 0);
  check('chase camera NaN dt safe', [cam.position.x, cam.position.y, cam.position.z].every(Number.isFinite));
  for (let i = 0; i < 240; i++) chase.update(cam, body, cs, DT, true, () => 0);
  const dist = Math.hypot(cam.position.x - body.x, cam.position.z - body.z);
  check('chase camera stays out of wall behind car', cam.position.z > -5.6 && dist < 5.2,
    `camZ=${cam.position.z.toFixed(2)} dist=${dist.toFixed(2)}`);
}

// Damage NaN guard.
{
  const d = new VehicleDamage();
  d.applyImpact(0, 1, NaN);
  check('damage NaN impact ignored', d.getAverageDamage() === 0);
}


// Phase 2: slope gravity, airborne control, landing scrub.
{
  const up = new VehiclePhysicsBody(spec); up.vz = 20;
  const flat = new VehiclePhysicsBody(spec); flat.vz = 20;
  for (let i=0;i<120;i++){ up.step(DT, inp({}), 'arcade',1,'asphalt',false,false,0,0,-0.3); flat.step(DT, inp({}), 'arcade',1,'asphalt',false,false,0,0,0); }
  check('uphill slope bleeds speed vs flat', up.forwardSpeed < flat.forwardSpeed - 1, `up=${up.forwardSpeed.toFixed(2)} flat=${flat.forwardSpeed.toFixed(2)}`);
  const down = new VehiclePhysicsBody(spec);
  for (let i=0;i<120;i++) down.step(DT, inp({}), 'arcade',1,'asphalt',false,false,0,0,0.3);
  check('parked car rolls downhill', down.forwardSpeed > 0.5, `fwd=${down.forwardSpeed.toFixed(2)}`);
  const air = new VehiclePhysicsBody(spec,0,5,0,0); air.vz=20; air.airborne=true;
  const gnd = new VehiclePhysicsBody(spec); gnd.vz=20;
  for (let i=0;i<60;i++){ air.step(DT, inp({steer:1}), 'arcade',1,'asphalt',false,false,0,0,0); gnd.step(DT, inp({steer:1}), 'arcade',1,'asphalt',false,false,0,0,0); }
  check('airborne steering greatly reduced', Math.abs(air.yaw) < Math.abs(gnd.yaw)*0.6, `air=${air.yaw.toFixed(3)} gnd=${gnd.yaw.toFixed(3)}`);
  const land = new VehiclePhysicsBody(spec,0,0.2,0,0); land.vz=30; land.vy=-12; land.airborne=true;
  land.step(DT, inp({}), 'arcade',1,'asphalt',false,false,0,0,0);
  check('hard landing scrubs speed', land.justLanded && land.vz < 29, `vz=${land.vz.toFixed(2)}`);
}

// Phase 5: AI lifts/brakes for slower rival directly ahead, not for clear road.
{
  const wps=[{x:0,z:0},{x:0,z:200},{x:50,z:400}] as never[];
  const ai=new RacingAI('Test','balanced'); const b=new VehiclePhysicsBody(spec,0,0,0,0); b.vz=30; b.speedKmh=108;
  const clear=ai.computeInput(b,wps as never,false,1,0,DT,0,1,[]);
  const ai2=new RacingAI('Test2','balanced');
  const blocked=ai2.computeInput(b,wps as never,false,1,0,DT,0,1,[{x:0.5,z:6,speedKmh:40}]);
  check('AI brakes for slow rival ahead', blocked.brake>0 && clear.brake===0, `blocked=${blocked.brake} clear=${clear.brake}`);
}
// Low-end perf profiles + fast governor (lag fix)
{
  const low = QUALITY_PROFILES.low;
  check('low profile is true low-end', low.pixelRatioCap <= 0.65 && !low.shadowsEnabled && low.viewDistanceChunks === 1 && low.trafficCount <= 3 && low.anisotropy === 1);
  check('medium below native res', QUALITY_PROFILES.medium.pixelRatioCap < 1);
  const gov = new AdaptiveQualityGovernor('high');
  gov.resetCooldown(0);
  let next: string | null = null;
  for (let i = 0; i < 90 && !next; i++) next = gov.tick(1 / 20, 'high', true); // 20fps
  check('severe lag drops straight to low fast', next === 'low', `next=${next}`);
  const gov2 = new AdaptiveQualityGovernor('high');
  gov2.resetCooldown(0);
  let next2: string | null = null;
  for (let i = 0; i < 60 * 6 && !next2; i++) next2 = gov2.tick(1 / 60, 'low', true);
  check('no upgrade without sustained headroom window', next2 === null || next2 === 'medium');
}
console.log(`\nAll ${passed} checks passed.`);
