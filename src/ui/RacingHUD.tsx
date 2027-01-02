import { Activity, Camera, Pause, RotateCcw } from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { CAMERA_ORDER } from '../camera/CameraManager';
import { ProjectApexGame } from '../game/Game';
import { CAMERA_LABELS, useApexStore } from '../game/store';
import { formatTime } from '../utils/MathUtils';

interface RacingHUDProps {
  game: ProjectApexGame;
}

export function RacingHUD({ game }: RacingHUDProps) {
  const hud = useApexStore((s) => s.hud);
  const screen = useApexStore((s) => s.screen);
  const profile = useApexStore((s) => s.profile);
  const perfOverlayOpen = useApexStore((s) => s.perfOverlayOpen);
  const togglePerfOverlay = useApexStore((s) => s.togglePerfOverlay);
  const mapCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const [camOpen, setCamOpen] = useState(false);
  const [isTouchDevice, setIsTouchDevice] = useState(false);
  const [isShortScreen, setIsShortScreen] = useState(false);
  const draggingOrbit = useRef(false);
  const lastDrag = useRef({ x: 0, y: 0 });

  useEffect(() => {
    const check = () => {
      setIsTouchDevice(
        'ontouchstart' in window || navigator.maxTouchPoints > 0 || window.innerWidth < 768
      );
      setIsShortScreen(window.innerHeight <= 480);
    };
    check();
    window.addEventListener('resize', check);
    window.addEventListener('orientationchange', check);
    return () => {
      window.removeEventListener('resize', check);
      window.removeEventListener('orientationchange', check);
    };
  }, []);

  // Camera menu must not linger under the pause overlay / after resume.
  useEffect(() => {
    if (screen !== 'playing') setCamOpen(false);
  }, [screen]);

  const touchMode = profile?.settings.showTouchControls || 'auto';
  const showTouchLayout = touchMode === 'on' || (touchMode === 'auto' && isTouchDevice);
  const compactHud = showTouchLayout || isShortScreen;

  const isMph = profile?.settings.units === 'mph';
  const speedDisplay = Math.round(hud.speedKmh * (isMph ? 0.621371 : 1));
  const unitLabel = isMph ? 'MPH' : 'KM/H';
  const gearLabel = hud.gear === -1 ? 'R' : hud.gear === 0 ? 'N' : String(hud.gear);
  const rpmPct = Math.min(1, hud.rpm / Math.max(1000, hud.maxRpm));
  const arcTotal = 210;
  const arcOffset = arcTotal * (1 - rpmPct);

  // Render live Canvas minimap with Apex City roads and entities
  useEffect(() => {
    const canvas = mapCanvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const w = canvas.width;
    const h = canvas.height;
    const cx = w / 2;
    const cy = h / 2;
    const scale = compactHud ? 0.11 : 0.14;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(10, 14, 20, 0.9)';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(cx, cy);
    // Rotate minimap so player forward faces UP
    ctx.rotate(hud.playerYaw - Math.PI);

    const segs = game.getRoadSegmentsForMinimap();
    const maxSegDistSq = 450 * 450;
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
      const mx = (s.a.x + s.b.x) * 0.5 - hud.playerX;
      const mz = (s.a.z + s.b.z) * 0.5 - hud.playerZ;
      const halfLen = s.length * 0.5 + 120;
      if (mx * mx + mz * mz > maxSegDistSq + halfLen * halfLen) continue;
      const ax = (s.a.x - hud.playerX) * scale;
      const az = (s.a.z - hud.playerZ) * scale;
      const bx = (s.b.x - hud.playerX) * scale;
      const bz = (s.b.z - hud.playerZ) * scale;
      ctx.strokeStyle = s.surface === 'dirt' ? 'rgba(180, 142, 96, 0.55)' : 'rgba(170, 182, 198, 0.45)';
      ctx.lineWidth = Math.max(2, s.width * scale * 0.72);
      ctx.lineCap = 'round';
      ctx.beginPath();
      ctx.moveTo(ax, az);
      ctx.lineTo(bx, bz);
      ctx.stroke();
    }

    // Entities
    for (const e of hud.minimapEntities) {
      const ex = (e.x - hud.playerX) * scale;
      const ez = (e.z - hud.playerZ) * scale;
      const eDist = Math.hypot(ex, ez);
      const eScale = e.kind === 'checkpoint' && eDist > cx - 8 ? (cx - 8) / Math.max(1,eDist) : 1;
      const px2 = ex * eScale, pz2 = ez * eScale;
      if (e.kind !== 'checkpoint' && eDist > cx - 4) continue;

      if (e.kind === 'traffic') {
        ctx.fillStyle = 'rgba(148,163,184,0.75)';
        ctx.fillRect(px2 - 1.5, pz2 - 1.5, 3, 3);
      } else if (e.kind === 'opponent') {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(px2, pz2, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'police') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(px2, pz2, 3.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'garage') {
        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(px2 - 3, pz2 - 3, 6, 6);
      } else if (e.kind === 'event') {
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(px2, pz2, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'checkpoint') {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(px2, pz2, 5.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();
    // North indicator (map rotates, north moves)
    const nAng = hud.playerYaw - Math.PI;
    ctx.fillStyle = '#e7e5e4'; ctx.font = 'bold 9px sans-serif'; ctx.textAlign='center';
    ctx.fillText('N', cx + Math.sin(nAng)*(cx-9), cy - Math.cos(nAng)*(cy-9) + 3);

    // Player chevron arrow pointing UP at center
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx - 4.5, cy + 5);
    ctx.lineTo(cx, cy + 2.5);
    ctx.lineTo(cx + 4.5, cy + 5);
    ctx.closePath();
    ctx.fill();
    // compactHud included: resize/rotate swaps the canvas element, and while
    // paused the position deps don't change, so it would stay blank.
  }, [game, compactHud, hud.playerX, hud.playerZ, hud.playerYaw, hud.minimapEntities]);

  return (
    <div
      className={`pointer-events-none fixed inset-0 z-10 flex flex-col justify-between gap-2 p-3 sm:p-5 ${
        // Short landscape (e.g. 780x360): touch buttons are in the bottom
        // corners, so the bottom-center speed panel can sit on the bottom
        // edge. The tall pb-20 lift pushed it into the middle of the
        // screen, covering the car.
        showTouchLayout && !isShortScreen ? 'pb-20 sm:pb-24' : ''
      } ${isShortScreen ? 'pb-2 sm:pb-2' : ''}`}
    >
      {/* Drag surface when Orbit camera is active */}
      {hud.cameraMode === 'orbit' && screen === 'playing' && (
        <div
          className="fixed inset-0 pointer-events-auto cursor-grab active:cursor-grabbing z-0 touch-none"
          onPointerDown={(e) => {
            draggingOrbit.current = true;
            lastDrag.current = { x: e.clientX, y: e.clientY };
            try {
              e.currentTarget.setPointerCapture(e.pointerId);
            } catch {
              // Pointer capture unsupported: pointerleave still ends the drag.
            }
          }}
          onPointerMove={(e) => {
            if (!draggingOrbit.current) return;
            game.addDrivingOrbit(e.clientX - lastDrag.current.x, e.clientY - lastDrag.current.y);
            lastDrag.current = { x: e.clientX, y: e.clientY };
          }}
          onPointerUp={() => {
            draggingOrbit.current = false;
          }}
          onPointerCancel={() => {
            draggingOrbit.current = false;
          }}
          onPointerLeave={() => {
            draggingOrbit.current = false;
          }}
        />
      )}

      {/* Top Bar: Region / Race Progress + Quick Buttons */}
      <div className="relative z-10 flex items-start justify-between gap-2 sm:gap-3 min-w-0">
        <div className="space-y-1.5 min-w-0">
          {hud.race.active ? (
            <div className="bg-[#0a0d12]/88 border border-white/10 px-2.5 sm:px-3.5 py-2 flex items-center gap-2.5 sm:gap-4 tabular-nums max-w-full overflow-hidden">
              <div>
                <div className="text-[10px] text-stone-400">Position</div>
                <div
                  className="text-xl font-bold text-amber-400 leading-none"
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  P{hud.race.position}
                  <span className="text-xs text-stone-400">/{hud.race.totalRacers}</span>
                </div>
              </div>
              <div className="h-7 w-px bg-white/10" />
              <div>
                <div className="text-[10px] text-stone-400">Lap</div>
                <div className="text-sm font-mono font-semibold text-white">
                  {hud.race.lap}/{hud.race.totalLaps}
                </div>
              </div>
              <div className="h-7 w-px bg-white/10" />
              <div>
                <div className="text-[10px] text-stone-400">Time</div>
                <div className="text-sm font-mono font-semibold text-white">
                  {formatTime(hud.race.elapsedMs)}
                </div>
              </div>
              <div className="hidden sm:block h-7 w-px bg-white/10" />
              <div className="hidden sm:block">
                <div className="text-[10px] text-stone-400">Next Gate</div>
                <div className="text-sm font-mono font-semibold text-stone-200">
                  {hud.race.nextCheckpointDist} m
                </div>
              </div>
            </div>
          ) : (
            <div className="bg-[#0a0d12]/80 border border-white/10 px-3 py-1.5">
              <div
                className="text-xs sm:text-sm font-semibold text-white leading-tight"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {hud.regionLabel}
              </div>
              <div className="text-[11px] font-mono tabular-nums text-stone-400">
                {hud.timeLabel} · {profile?.credits.toLocaleString() || 0} CR
              </div>
            </div>
          )}

          {/* Police Pursuit Heat Bar */}
          {hud.pursuit.active && (
            <div className="bg-[#0a0d12]/90 border border-red-500/45 px-3 py-1.5 flex items-center gap-3">
              <span className="text-xs font-semibold text-red-400">
                {hud.pursuit.evading ? 'Evading Pursuit' : `Pursuit Heat ${hud.pursuit.heatLevel}`}
              </span>
              <div className="flex gap-1">
                {[1, 2, 3, 4].map((lvl) => (
                  <span
                    key={lvl}
                    className={`w-3.5 h-1.5 ${
                      lvl <= hud.pursuit.heatLevel
                        ? hud.pursuit.evading
                          ? 'bg-sky-400'
                          : 'bg-red-500'
                        : 'bg-white/15'
                    }`}
                  />
                ))}
              </div>
              {hud.pursuit.evading && (
                <div className="w-16 h-1.5 bg-white/15 overflow-hidden">
                  <div
                    className="h-full bg-sky-400"
                    style={{ width: `${Math.round(hud.pursuit.evadeProgress * 100)}%` }}
                  />
                </div>
              )}
            </div>
          )}

          {/* Compact top-left minimap on touch / phone landscape so steering buttons never cover it */}
          {compactHud && (
            <div className="border border-white/15 overflow-hidden bg-[#0a0d12]/88 w-[88px] h-[88px]">
              <canvas ref={mapCanvasRef} width={88} height={88} className="block" />
            </div>
          )}
        </div>

        {/* Top Right Compact Controls + Toggleable Performance Overlay */}
        <div className="flex flex-col items-end gap-1.5 shrink-0">
          <div className="pointer-events-auto relative flex items-center gap-1 sm:gap-1.5">
            <button
              onClick={(e) => {
                e.currentTarget.blur();
                togglePerfOverlay();
              }}
              className={`p-2 border cursor-pointer ${
                perfOverlayOpen
                  ? 'bg-amber-500 text-neutral-950 border-amber-300'
                  : 'bg-[#0a0d12]/84 text-stone-200 border-white/12 hover:border-amber-400/60'
              }`}
              title="Toggle Performance Overlay (F3)"
              aria-label="Toggle Performance Overlay"
            >
              <Activity className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={(e) => {
                e.currentTarget.blur();
                setCamOpen((v) => !v);
              }}
              className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium bg-[#0a0d12]/84 text-stone-200 border border-white/12 hover:border-amber-400/60 cursor-pointer whitespace-nowrap"
              title="Select Camera View (C to cycle)"
            >
              <Camera className="w-3.5 h-3.5 text-amber-400" />
              <span className="hidden sm:inline">{CAMERA_LABELS[hud.cameraMode]}</span>
            </button>
            {camOpen && (
              <div className="absolute right-0 top-10 bg-[#0a0d12]/96 border border-white/15 p-1 flex flex-col min-w-[128px] z-30">
                {CAMERA_ORDER.map((mode) => (
                  <button
                    key={mode}
                    onClick={(e) => {
                      e.currentTarget.blur();
                      game.setCameraMode(mode);
                      setCamOpen(false);
                    }}
                    className={`px-2.5 py-1.5 text-xs text-left cursor-pointer ${
                      hud.cameraMode === mode
                        ? 'bg-amber-500 text-neutral-950 font-semibold'
                        : 'text-stone-200 hover:bg-white/10'
                    }`}
                  >
                    {CAMERA_LABELS[mode]}
                  </button>
                ))}
              </div>
            )}
            <button
              onClick={(e) => {
                e.currentTarget.blur();
                game.resetPlayerToRoad();
              }}
              className="p-2 bg-[#0a0d12]/84 text-stone-200 border border-white/12 hover:border-amber-400/60 cursor-pointer"
              title="Reset Car (R)"
              aria-label="Reset Car"
            >
              <RotateCcw className="w-3.5 h-3.5" />
            </button>
            <button
              onClick={(e) => {
                e.currentTarget.blur();
                game.setScreen('paused');
              }}
              className="p-2 bg-[#0a0d12]/84 text-stone-200 border border-white/12 hover:border-amber-400/60 cursor-pointer"
              title="Pause (Esc)"
              aria-label="Pause"
            >
              <Pause className="w-3.5 h-3.5" />
            </button>
          </div>

          {perfOverlayOpen && (
            <div className="bg-[#0a0d12]/92 border border-white/15 px-2.5 py-2 text-[10px] font-mono tabular-nums text-stone-200 min-w-[160px] space-y-0.5">
              <div className="flex justify-between gap-3">
                <span className="text-stone-400">FPS</span>
                <span className={hud.fps >= 55 ? 'text-emerald-400' : hud.fps >= 30 ? 'text-amber-400' : 'text-red-400'}>
                  {hud.fps}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-stone-400">Frame</span>
                <span>{hud.frameTimeMs.toFixed(1)} ms</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-stone-400">Draws</span>
                <span className={hud.drawCalls < 200 ? 'text-emerald-400' : hud.drawCalls < 280 ? 'text-amber-400' : 'text-red-400'}>
                  {hud.drawCalls}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-stone-400">Tris</span>
                <span className={hud.triangles < 500_000 ? 'text-emerald-400' : hud.triangles < 750_000 ? 'text-amber-400' : 'text-red-400'}>{hud.triangles.toLocaleString()}</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-stone-400">Geo/Tex</span>
                <span>
                  {hud.geometries}/{hud.textures}
                </span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-stone-400">Physics</span>
                <span>{hud.physicsMs.toFixed(2)} ms</span>
              </div>
              <div className="flex justify-between gap-3">
                <span className="text-stone-400">Heap</span>
                <span>{hud.jsHeapMb !== null ? `${hud.jsHeapMb} MB` : 'N/A'}</span>
              </div>
            </div>
          )}
        </div>
      </div>

      {/* Center Messages: Takedown / Stunts / Countdown + Launch Zone / Slipstream / Wrong Way / Drift Combo */}
      <div className="flex flex-col items-center gap-1.5 min-h-0 max-w-full px-1 text-center">
        {hud.takedownLabel && (
          <div
            className="max-w-full px-3 sm:px-5 py-1.5 bg-amber-500 text-neutral-950 border border-amber-200 text-xs sm:text-base font-extrabold tracking-widest uppercase shadow-lg"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {hud.takedownLabel}
          </div>
        )}

        {hud.stuntLabel && !hud.takedownLabel && (
          <div
            className="px-4 py-1 bg-[#0a0d12]/90 border border-cyan-400/75 text-cyan-300 text-xs sm:text-sm font-bold tracking-wider uppercase"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {hud.stuntLabel}
          </div>
        )}

        {hud.race.active && hud.race.countdown >= 0 && (
          <div className="flex flex-col items-center gap-1.5">
            <div
              className="text-6xl sm:text-7xl font-bold text-amber-400 drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)] leading-none"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {hud.race.countdown === 0 ? 'GO' : hud.race.countdown}
            </div>
            {hud.race.countdown > 0 && (
              <div className="bg-[#0a0d12]/88 border border-white/15 px-3 py-1 flex flex-col items-center gap-1">
                <div className="text-[10px] font-mono tracking-wider text-stone-300 uppercase">
                  Hold Gas in Green Zone for Launch Boost
                </div>
                <div className="relative w-36 h-2 bg-white/12 overflow-hidden">
                  <div className="absolute inset-y-0 left-[52%] w-[42%] bg-emerald-500/35 border-x border-emerald-400/70" />
                  <div
                    className={`h-full transition-[width] duration-75 ${
                      hud.launchReadyPct >= 0.52 && hud.launchReadyPct <= 0.94
                        ? 'bg-emerald-400'
                        : 'bg-amber-400'
                    }`}
                    style={{ width: `${Math.round(hud.launchReadyPct * 100)}%` }}
                  />
                </div>
              </div>
            )}
          </div>
        )}

        {hud.slipstreamActive && (
          <div className="px-3 py-0.5 bg-sky-500/20 border border-sky-400/65 text-sky-300 text-[11px] font-bold tracking-widest uppercase">
            Slipstream Drafting · +Speed &amp; Nitro
          </div>
        )}

        {hud.race.wrongWay && (
          <div
            className="px-4 py-1.5 bg-red-600/90 text-white text-sm font-bold tracking-wider"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Wrong Way
          </div>
        )}

        {(hud.liveDriftPoints > 30 || (hud.race.active && (hud.race.currentDrift > 15 || hud.race.raceType === 'drift'))) && (
          <div className="bg-[#0a0d12]/84 border border-amber-400/40 px-3 py-1 text-center font-mono tabular-nums flex items-center gap-2">
            <span className="text-xs text-stone-300">
              Drift {hud.driftCombo > 1 ? `x${hud.driftCombo}` : ''}
            </span>
            <span className="text-sm font-semibold text-amber-400">
              {hud.liveDriftPoints > 30 ? hud.liveDriftPoints : hud.race.driftScore + hud.race.currentDrift}
            </span>
          </div>
        )}

        {hud.nearbyPrompt && (
          <button
            onClick={() => game.triggerNearbyInteraction()}
            className="pointer-events-auto bg-[#0a0d12]/92 border border-amber-400/70 px-4 py-2 text-center hover:bg-[#141a24] cursor-pointer"
          >
            <div
              className="text-sm font-semibold text-amber-400"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              {hud.nearbyPrompt.title}
            </div>
            <div className="text-xs text-stone-200">{hud.nearbyPrompt.subtitle}</div>
          </button>
        )}
      </div>

      {/* Bottom Row: Desktop Minimap (left) + Speedometer (bottom-center on touch/phone, bottom-right on desktop) */}
      <div
        className={`relative z-10 flex items-end gap-3 ${
          compactHud ? 'justify-center pb-0' : 'justify-between'
        }`}
      >
        {!compactHud && (
          <div className="border border-white/15 overflow-hidden bg-[#0a0d12]/90">
            <canvas ref={mapCanvasRef} width={148} height={148} className="block" />
          </div>
        )}

        <div className={`flex items-end gap-3 ${compactHud ? '' : 'ml-auto'}`}>
          {!compactHud && (
            <div className="hidden md:block text-[11px] text-stone-400 bg-[#0a0d12]/72 border border-white/8 px-2.5 py-1">
              WASD drive · Shift/N nitro · Space handbrake · C camera · R reset
            </div>
          )}

          <div
            className={`relative bg-[#0a0d12]/88 border border-white/12 flex flex-col ${
              isShortScreen ? 'px-2 py-1 gap-0.5' : compactHud ? 'px-2.5 py-1.5 gap-1' : 'px-4 py-3 gap-2'
            }`}
          >
            <div className={`flex items-center ${compactHud ? 'gap-2' : 'gap-3'}`}>
              <div className={`relative flex items-center justify-center ${isShortScreen ? 'w-9 h-9' : compactHud ? 'w-11 h-11' : 'w-16 h-16'}`}>
                <svg viewBox="0 0 100 100" className="w-full h-full -rotate-[215deg]">
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    fill="none"
                    stroke="rgba(255,255,255,0.12)"
                    strokeWidth="7"
                    strokeDasharray={`${arcTotal} 300`}
                    strokeLinecap="butt"
                  />
                  <circle
                    cx="50"
                    cy="50"
                    r="40"
                    fill="none"
                    stroke={rpmPct > 0.86 ? '#ef4444' : '#f59e0b'}
                    strokeWidth="7"
                    strokeDasharray={`${arcTotal} 300`}
                    strokeDashoffset={arcOffset}
                    strokeLinecap="butt"
                  />
                </svg>
                <span
                  className={`absolute font-bold text-white tabular-nums ${compactHud ? 'text-sm' : 'text-xl'}`}
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {gearLabel}
                </span>
              </div>

              <div className={`text-right ${compactHud ? 'min-w-[58px]' : 'min-w-[76px]'}`}>
                <div
                  className={`font-bold leading-none text-white tabular-nums ${
                    isShortScreen ? 'text-xl' : compactHud ? 'text-2xl' : 'text-3xl sm:text-4xl'
                  }`}
                  style={{ fontFamily: 'var(--font-display)' }}
                >
                  {speedDisplay}
                </div>
                <div className={`text-stone-400 font-mono tabular-nums ${compactHud ? 'text-[9px] mt-0.5' : 'text-[11px] mt-1'}`}>
                  {compactHud ? unitLabel : `${unitLabel} · ${Math.round(hud.rpm / 100) * 100} RPM`}
                </div>
              </div>
            </div>

            {/* Nitro Reserve Bar */}
            <div className="flex items-center gap-1.5">
              <span
                className={`text-[9px] font-bold tracking-wider uppercase ${
                  hud.nitroActive ? 'text-amber-300' : 'text-cyan-400'
                }`}
              >
                {compactHud ? 'NOS' : 'Nitro'}
              </span>
              <div className="flex-1 h-1.5 bg-white/12 overflow-hidden min-w-[60px]">
                <div
                  className={`h-full transition-[width] duration-75 ${
                    hud.nitroActive ? 'bg-amber-400' : 'bg-cyan-400'
                  }`}
                  style={{ width: `${Math.round(hud.nitro * 100)}%` }}
                />
              </div>
              {!compactHud && (
                <span className="text-[10px] font-mono tabular-nums text-stone-400 w-8 text-right">
                  {Math.round(hud.nitro * 100)}%
                </span>
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
