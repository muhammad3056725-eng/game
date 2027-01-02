import { useEffect, useRef } from 'react';
import { ProjectApexGame } from '../game/Game';
import { useApexStore } from '../game/store';
import { RACE_EVENTS } from '../racing/RaceEvent';
import { COLLECTIBLES } from '../features/ProgressionExtras';
import { REGION_INFO, WORLD_HALF_SIZE } from '../game/GameConfig';

export function FullMap({ game }: { game: ProjectApexGame }) {
  const hud = useApexStore((s) => s.hud);
  const profile = useApexStore((s) => s.profile);
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => {
    const cv = ref.current; if (!cv) return;
    const ctx = cv.getContext('2d'); if (!ctx) return;
    const W = cv.width, H = cv.height;
    const px = (x: number) => ((x + WORLD_HALF_SIZE) / (WORLD_HALF_SIZE * 2)) * W;
    const pz = (z: number) => ((z + WORLD_HALF_SIZE) / (WORLD_HALF_SIZE * 2)) * H;
    ctx.fillStyle = '#0b1018'; ctx.fillRect(0, 0, W, H);
    for (const r of Object.values(REGION_INFO)) {
      ctx.fillStyle = r.accent + '22';
      ctx.beginPath(); ctx.arc(px(r.centerX), pz(r.centerZ), W * 0.16, 0, Math.PI * 2); ctx.fill();
      ctx.fillStyle = '#e7e5e4'; ctx.font = '11px sans-serif';
      ctx.fillText(r.label, px(r.centerX) - 40, pz(r.centerZ));
    }
    ctx.strokeStyle = '#78716c'; ctx.lineWidth = 1.4;
    for (const seg of game.getRoadSegmentsForMinimap()) {
      ctx.beginPath(); ctx.moveTo(px(seg.a.x), pz(seg.a.z)); ctx.lineTo(px(seg.b.x), pz(seg.b.z)); ctx.stroke();
    }
    const got = new Set(profile?.collectibles ?? []);
    for (const c of COLLECTIBLES) {
      ctx.fillStyle = got.has(c.id) ? '#44403c' : '#22d3ee';
      ctx.fillRect(px(c.x) - 2, pz(c.z) - 2, 4, 4);
    }
    for (const ev of RACE_EVENTS) {
      ctx.fillStyle = '#f59e0b';
      ctx.beginPath(); ctx.arc(px(ev.waypoints[0].x), pz(ev.waypoints[0].z), 4, 0, Math.PI * 2); ctx.fill();
    }
    // Player arrow
    ctx.save(); ctx.translate(px(hud.playerX), pz(hud.playerZ)); ctx.rotate(Math.atan2(Math.sin(hud.playerYaw), -Math.cos(hud.playerYaw)) + Math.PI);
    ctx.fillStyle = '#fff'; ctx.beginPath(); ctx.moveTo(0, -8); ctx.lineTo(5, 6); ctx.lineTo(-5, 6); ctx.closePath(); ctx.fill(); ctx.restore();
  }, [game, hud.playerX, hud.playerZ, hud.playerYaw, profile]);
  return (
    <div className="fixed inset-0 z-40 flex flex-col items-center justify-center bg-black/85 p-3">
      <div className="flex w-full max-w-[min(92vw,92vh)] items-center justify-between pb-2">
        <h2 className="text-lg font-bold text-white">Apex City — 4 × 4 km</h2>
        <button className="text-stone-200 text-sm" onClick={() => game.setScreen('playing')}>Close (M)</button>
      </div>
      <canvas ref={ref} width={720} height={720} className="max-w-[92vw] max-h-[82vh] border border-white/15" />
      <p className="pt-2 text-xs text-stone-400">Amber = events · Cyan = apex shards · White arrow = you</p>
    </div>
  );
}
