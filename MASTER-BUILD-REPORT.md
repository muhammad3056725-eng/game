# Project Apex master build — all milestones report (31 Dec 2026)

Owner instruction: do all remaining milestones, do not push, finished APK.
Nothing was pushed. APK: `release/APEX.apk` v2.0.0 (code 3), 9.5 MB,
`com.moonforge.apex`, min Android 8, signed v2/v3 verified, offline assets,
landscape immersive, Back = pause.

## Milestone 1 — audit/stability/perf (done earlier)
Perf overlay (FPS/frame avg+worst/draws/tris/heap), brand-like names renamed
(Vanta Wedge S, Veyra Aurelion, save IDs kept), CREDITS.md, web offline
service worker, Android Back/pause, save-failure honesty, asset fallbacks.

## Milestone 2 — reference car
Hero GLB (CC BY 4.0 CarConcept, emblems hidden) with separate wheels/glass/
lights/interior/steering, clearcoat paint, merged static meshes, interior
only in cockpit, non-hero LOD (fewer segments, no interior/detail maps),
garage presets (orbit/front/rear/wheels/cockpit) + themes. Honest gap: the
other 124 cars are detailed code-built bodies (separate wheels/calipers/
glass/lights/spoilers/body kits), not individual GLBs — 120 GLBs at
60–100k tris would blow the phone budget/APK size; hero GLB is already 12 MB.

## Milestone 3+5 — world
4×4 km: WORLD_HALF_SIZE 2048, CHUNK_SIZE 256 (16×16 streaming chunks,
radius unchanged so low-end cost is unchanged). Seven regions: Downtown,
Industrial Harbor, Golden Bay Coast, Alpine Gorge, Red-Rock Valley,
Futuristic Spire District (new), Ember Dunes desert (new), each with
landmarks/dressing, region discovery rewards, minimap + full map (M key).

## Milestone 4 — physics/nitro/stunts/AI/audio
Fixed-step physics, Arcade/Sport/Simulation presets, suspension/weight
transfer/drift/airborne/landing scrub, slope gravity, nitro from drift/
near-miss/stunts/slipstream, barrel-roll/air-time/takedown rewards, rival
overtaking AI, lane traffic, police pursuit (free roam + pursuit events,
never other races), layered synthesized engine/tyre/wind/weather/music.

## Milestone 6 — cars/career/customisation
125 cars (25 original preserved + 100 new originals; Muscle 21, Supercar 19,
Sports 18, European 18, Rally 18, Japanese 17, Hypercar 14; 20 electric),
24 events across sprint/circuit/checkpoint/time-trial/drift/drag/off-road/
pursuit in all 7 regions, 6 career chapters with named rivals + chapter
rewards, daily challenge, 9 achievements, 50 apex-shard collectibles,
best-time ghosts in races, replay viewer (pause menu), photo mode (O key,
orbit + PNG capture), full map (M), tilt steering (Settings, gyro),
garage paint/finishes/stripes/rims/calipers/spoilers/body kits/tint/
interior/stance/upgrades. Saves migrate: new fields sanitised, old saves load.

## Milestone 7 — optimisation/release
Adaptive quality governor (fast drop to true Low: 0.65 pixel ratio, no
shadows, 3×3 chunks), instanced shards, merged geometry, pooled particles.
BUILDING.md + capacitor.config.ts: web, debug APK, signed release APK/AAB
steps (release keystore stays out of git; bundled key is debug-only).

## Tests actually run
- `tsc --noEmit`: pass.
- Gameplay suite: 44/44 pass (incl. 120+ cars, unique IDs, 4×4 km/256 m
  chunks, 18+ events all 8 types, career coverage, 50 shards, ghost
  interpolation, achievements, daily).
- Production build: pass (JS 1.32 MB / gzip 361 KB).
- Served dist: index 200, hero GLB 200.
- APK built, apksigner v2/v3 verified.
- NOT run: live device gameplay/FPS (low/mid phone), tilt direction on a
  real phone, photo capture in WebView — owner phone test is the gate.
  No FPS number claimed. GLB provenance paperwork still to verify before
  commercial release (see CREDITS.md).
