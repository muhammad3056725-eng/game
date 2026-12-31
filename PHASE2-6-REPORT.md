# PROJECT APEX — Phases 2–6 Report — Dec 31, 2026
Local only (~/workspace/game-repo-debug), nothing pushed. Prior Phase 1 + gameplay-debug fixes preserved; no system replaced, no feature removed. Owner rule: no regressions — every phase tested before next; no failing change kept.

## Phase 2 — Vehicle physics (src/physics/VehiclePhysics.ts, gameplay.test.ts)
- Slope gravity from unit ground normal: uphill bleeds speed, downhill gains, parked car rolls on grade unless braking/handbrake; none while airborne.
- Airborne: yaw authority 22%, lateral friction near-zero (momentum preserved in flight).
- Hard landing (vy<-3.5): speed scrub up to 20% + suspension compression.
- Tests: +4 checks (uphill vs flat, downhill roll, airborne steer, landing scrub) — 29/29 pass, tsc pass.

## Phase 3 — Graphics (Renderer.ts, Lighting.ts, Game.ts)
- PCFSoftShadowMap on real GPUs (PCF on software GL).
- scene.environmentIntensity: 0.9 day → 0.35 night, +wet lift in rain (clearcoat paint reflections follow time/weather).
- LightingRig.dispose() (shadow map, lights, fog) wired into Game.dispose — closes Phase 1 known leak.
- Existing preserved: ACES, clearcoat GLB paint, wet asphalt roughness, day/night, weather.
- Tests: tsc + production build pass. No live visual test (no headless browser in VM).

## Phase 4 — Open world (WorldManager.ts)
- Streaming hysteresis: chunks kept one ring beyond build radius; boundary back/forth no longer dispose+rebuild thrash/hitches. Build budget (1/frame, nearest first) unchanged.
- Tests: tsc, 29/29 gameplay, build pass.

## Phase 5 — Gameplay (RacingAI.ts, RaceManager.ts)
- Overtaking: AI sees player + rival opponents; rival ahead in lane shifts aim to free side (aggressive wider), lift throttle if close+slower, brake if very close+much slower. Optional param, backward compatible.
- Existing personalities/catch-up/recovery preserved.
- Tests: +1 check (brakes for slow rival, clear road no brake) — 30/30 pass, tsc pass.

## Phase 6 — Mobile (MobileControls.tsx)
- Safe-area insets (notch/home indicator) on touch controls; long-press context menu/callout suppressed mid-race.
- Existing preserved: multitouch ref-counting, 44px+ targets, adaptive quality governor, low tier 0.8 pixel ratio/no shadows.
- Tests: tsc, 30/30 gameplay, build pass (JS 1.3MB, chunk warning pre-existing).

## Honest gaps
- No live browser/device test in VM: startup/menu/free-roam/race/garage/pause/mobile visuals NOT executed — owner device test is the gate. Do not claim AAA/Asphalt parity.
- GLB 11.8MB + JS 1.3MB remain load-time costs; compression/code-split not done (risk vs benefit, needs device measurement).
- Physics is improved arcade bicycle model, not a dedicated engine — no rewrite, per instruction.
