import { Camera, Pause, RotateCcw } from 'lucide-react';
import { useEffect, useRef } from 'react';
import { ProjectApexGame } from '../game/Game';
import { CAMERA_LABELS, useApexStore } from '../game/store';
import { formatTime } from '../utils/MathUtils';

interface RacingHUDProps {
  game: ProjectApexGame;
}

export function RacingHUD({ game }: RacingHUDProps) {
  const hud = useApexStore((s) => s.hud);
  const profile = useApexStore((s) => s.profile);
  const mapCanvasRef = useRef<HTMLCanvasElement | null>(null);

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
    const scale = 0.24;

    ctx.clearRect(0, 0, w, h);
    ctx.fillStyle = 'rgba(10, 14, 20, 0.9)';
    ctx.fillRect(0, 0, w, h);

    ctx.save();
    ctx.translate(cx, cy);
    // Rotate minimap so player forward faces UP
    ctx.rotate(hud.playerYaw - Math.PI);

    const segs = game.getRoadSegmentsForMinimap();
    for (let i = 0; i < segs.length; i++) {
      const s = segs[i];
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
      if (Math.hypot(ex, ez) > cx - 4) continue;

      if (e.kind === 'traffic') {
        ctx.fillStyle = 'rgba(148,163,184,0.75)';
        ctx.fillRect(ex - 1.5, ez - 1.5, 3, 3);
      } else if (e.kind === 'opponent') {
        ctx.fillStyle = '#38bdf8';
        ctx.beginPath();
        ctx.arc(ex, ez, 3.2, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'police') {
        ctx.fillStyle = '#ef4444';
        ctx.beginPath();
        ctx.arc(ex, ez, 3.6, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'garage') {
        ctx.fillStyle = '#06b6d4';
        ctx.fillRect(ex - 3, ez - 3, 6, 6);
      } else if (e.kind === 'event') {
        ctx.fillStyle = '#f59e0b';
        ctx.beginPath();
        ctx.arc(ex, ez, 3.5, 0, Math.PI * 2);
        ctx.fill();
      } else if (e.kind === 'checkpoint') {
        ctx.strokeStyle = '#facc15';
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(ex, ez, 5.2, 0, Math.PI * 2);
        ctx.stroke();
      }
    }
    ctx.restore();

    // Player chevron arrow pointing UP at center
    ctx.fillStyle = '#f59e0b';
    ctx.beginPath();
    ctx.moveTo(cx, cy - 6);
    ctx.lineTo(cx - 4.5, cy + 5);
    ctx.lineTo(cx, cy + 2.5);
    ctx.lineTo(cx + 4.5, cy + 5);
    ctx.closePath();
    ctx.fill();
  }, [game, hud.playerX, hud.playerZ, hud.playerYaw, hud.minimapEntities]);

  return (
    <div className="pointer-events-none fixed inset-0 z-10 flex flex-col justify-between p-3 sm:p-5">
      {/* Top Bar: Region / Race Progress + Quick Buttons */}
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-1.5">
          {hud.race.active ? (
            <div className="bg-[#0a0d12]/88 border border-white/10 px-3.5 py-2 flex items-center gap-4 tabular-nums">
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
        </div>

        {/* Top Right Compact Controls */}
        <div className="pointer-events-auto flex items-center gap-1.5">
          <button
            onClick={() => game.cycleCameraMode()}
            className="flex items-center gap-1.5 px-2.5 py-2 text-xs font-medium bg-[#0a0d12]/84 text-stone-200 border border-white/12 hover:border-amber-400/60 cursor-pointer whitespace-nowrap"
            title="Switch Camera (C)"
          >
            <Camera className="w-3.5 h-3.5 text-amber-400" />
            <span className="hidden sm:inline">{CAMERA_LABELS[hud.cameraMode]}</span>
          </button>
          <button
            onClick={() => game.resetPlayerToRoad()}
            className="p-2 bg-[#0a0d12]/84 text-stone-200 border border-white/12 hover:border-amber-400/60 cursor-pointer"
            title="Reset Car (R)"
            aria-label="Reset Car"
          >
            <RotateCcw className="w-3.5 h-3.5" />
          </button>
          <button
            onClick={() => game.setScreen('paused')}
            className="p-2 bg-[#0a0d12]/84 text-stone-200 border border-white/12 hover:border-amber-400/60 cursor-pointer"
            title="Pause (Esc)"
            aria-label="Pause"
          >
            <Pause className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Center Messages: Countdown / Wrong Way / Drift Score / Event Prompt */}
      <div className="flex flex-col items-center gap-2">
        {hud.race.active && hud.race.countdown >= 0 && (
          <div
            className="text-6xl sm:text-7xl font-bold text-amber-400 drop-shadow-[0_4px_12px_rgba(0,0,0,0.85)]"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            {hud.race.countdown === 0 ? 'GO' : hud.race.countdown}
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

        {hud.race.active && (hud.race.currentDrift > 15 || hud.race.raceType === 'drift') && (
          <div className="bg-[#0a0d12]/82 border border-amber-400/35 px-3 py-1 text-center font-mono tabular-nums">
            <span className="text-xs text-stone-400 mr-2">Drift</span>
            <span className="text-sm font-semibold text-amber-400">
              {hud.race.driftScore + hud.race.currentDrift}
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

      {/* Bottom Row: Minimap (left) + Digital/Analog Tachometer (right) */}
      <div className="flex items-end justify-between gap-3">
        <div className="hidden sm:block border border-white/15 overflow-hidden bg-[#0a0d12]/90">
          <canvas ref={mapCanvasRef} width={148} height={148} className="block" />
        </div>

        <div className="flex items-end gap-3 ml-auto">
          <div className="hidden md:block text-[11px] text-stone-400 bg-[#0a0d12]/72 border border-white/8 px-2.5 py-1">
            WASD drive · Space handbrake · C camera · R reset
          </div>

          <div className="relative bg-[#0a0d12]/88 border border-white/12 px-4 py-3 flex items-center gap-3">
            <div className="relative w-16 h-16 flex items-center justify-center">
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
                className="absolute text-xl font-bold text-white tabular-nums"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {gearLabel}
              </span>
            </div>

            <div className="text-right min-w-[76px]">
              <div
                className="text-3xl sm:text-4xl font-bold leading-none text-white tabular-nums"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                {speedDisplay}
              </div>
              <div className="text-[11px] text-stone-400 mt-1 font-mono tabular-nums">
                {unitLabel} · {Math.round(hud.rpm / 100) * 100} RPM
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
