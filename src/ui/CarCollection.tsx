import { ArrowLeft, Check } from 'lucide-react';
import { useState } from 'react';
import { ProjectApexGame } from '../game/Game';
import { useApexStore } from '../game/store';
import { getVehicleBaseStats, VEHICLE_CLASS_TABS, VEHICLE_REGISTRY } from '../vehicles/VehicleRegistry';

interface CarCollectionProps {
  game: ProjectApexGame;
}

export function CarCollection({ game }: CarCollectionProps) {
  const profile = useApexStore((s) => s.profile);
  const selectedId = useApexStore((s) => s.selectedGarageVehicleId);
  const [activeTier, setActiveTier] = useState<number | 'all'>('all');

  if (!profile) return null;

  const filtered =
    activeTier === 'all'
      ? VEHICLE_REGISTRY
      : VEHICLE_REGISTRY.filter((v) => v.tier === activeTier);

  const activeTabInfo =
    activeTier === 'all'
      ? null
      : VEHICLE_CLASS_TABS.find((t) => t.tier === activeTier) || null;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      <header className="pointer-events-auto flex flex-col gap-2.5 px-4 sm:px-6 py-3 bg-[#0a0d12]/90 border-b border-white/10">
        <div className="flex items-center justify-between gap-4">
          <div className="flex items-center gap-3">
            <button
              onClick={() => game.setScreen('menu')}
              className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-stone-200 border border-white/12 hover:border-amber-400/60 cursor-pointer whitespace-nowrap"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Menu
            </button>
            <div>
              <h2
                className="text-base sm:text-lg font-bold text-white leading-tight whitespace-nowrap"
                style={{ fontFamily: 'var(--font-display)' }}
              >
                Car Collection
              </h2>
              <div className="text-[11px] text-stone-400 hidden sm:block">
                {activeTabInfo
                  ? `${activeTabInfo.label} — ${activeTabInfo.subtitle}`
                  : `${VEHICLE_REGISTRY.length} Performance Vehicles · 5 Classes`}
              </div>
            </div>
          </div>

          <div className="text-xs sm:text-sm font-mono tabular-nums text-amber-400 font-semibold whitespace-nowrap">
            {profile.credits.toLocaleString()} CR
          </div>
        </div>

        {/* Class filter strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto apex-scroll pb-0.5">
          <button
            onClick={() => setActiveTier('all')}
            className={`px-2.5 py-1 text-[11px] font-semibold border cursor-pointer whitespace-nowrap ${
              activeTier === 'all'
                ? 'bg-amber-500 text-neutral-950 border-amber-400'
                : 'bg-[#10151f] text-stone-300 border-white/12 hover:border-white/30'
            }`}
          >
            All ({VEHICLE_REGISTRY.length})
          </button>
          {VEHICLE_CLASS_TABS.map((tab) => {
            const count = VEHICLE_REGISTRY.filter((v) => v.tier === tab.tier).length;
            const isSel = activeTier === tab.tier;
            return (
              <button
                key={tab.tier}
                onClick={() => setActiveTier(tab.tier)}
                className={`px-2.5 py-1 text-[11px] font-semibold border cursor-pointer whitespace-nowrap ${
                  isSel
                    ? 'bg-amber-500 text-neutral-950 border-amber-400'
                    : 'bg-[#10151f] text-stone-300 border-white/12 hover:border-white/30'
                }`}
              >
                {tab.label} ({count})
              </button>
            );
          })}
        </div>
      </header>

      <div className="pointer-events-auto bg-[#090c12]/92 border-t border-white/10 px-3 sm:px-4 py-3 sm:py-4 overflow-x-auto overflow-y-auto max-h-[62dvh] apex-scroll shrink-0">
        <div className="flex gap-3 min-w-max mx-auto max-w-6xl">
          {filtered.map((v) => {
            const owned = profile.ownedVehicles.includes(v.id);
            const active = profile.activeVehicleId === v.id;
            const viewing = selectedId === v.id;
            const stats = getVehicleBaseStats(v.id);
            const speedPct = Math.min(100, Math.round((stats.topSpeedKmh / 410) * 100));
            return (
              <div
                key={v.id}
                onClick={() => game.rebuildGarageVehicle(v.id)}
                className={`w-56 sm:w-60 p-3 sm:p-3.5 border cursor-pointer transition-colors flex flex-col justify-between ${
                  viewing
                    ? 'bg-[#151b26] border-amber-400'
                    : 'bg-[#0e1219] border-white/10 hover:border-white/30'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between text-[10px] text-stone-400 mb-0.5">
                    <span>{v.category}</span>
                    <span>
                      C{v.tier} · {v.drivetrain}
                    </span>
                  </div>
                  <div
                    className="text-sm sm:text-base font-semibold text-white leading-snug"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {v.name}
                  </div>
                  <div className="text-[11px] text-stone-400 mb-2 truncate">
                    {v.brandHomage} · {stats.powerHp} HP
                  </div>

                  {/* Compact 3-bar spec breakdown */}
                  <div className="space-y-1 mb-2.5 text-[10px]">
                    <div className="flex items-center gap-2">
                      <span className="text-stone-400 w-10">Speed</span>
                      <div className="flex-1 h-1 bg-white/10">
                        <div className="h-full bg-amber-400" style={{ width: `${speedPct}%` }} />
                      </div>
                      <span className="font-mono tabular-nums text-stone-300 w-7 text-right">
                        {stats.topSpeedKmh}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-stone-400 w-10">Accel</span>
                      <div className="flex-1 h-1 bg-white/10">
                        <div className="h-full bg-sky-400" style={{ width: `${stats.acceleration}%` }} />
                      </div>
                      <span className="font-mono tabular-nums text-stone-300 w-7 text-right">
                        {stats.acceleration}
                      </span>
                    </div>
                    <div className="flex items-center gap-2">
                      <span className="text-stone-400 w-10">Grip</span>
                      <div className="flex-1 h-1 bg-white/10">
                        <div className="h-full bg-emerald-400" style={{ width: `${stats.handling}%` }} />
                      </div>
                      <span className="font-mono tabular-nums text-stone-300 w-7 text-right">
                        {stats.handling}
                      </span>
                    </div>
                  </div>
                </div>

                {active ? (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      game.setScreen('garage');
                    }}
                    className="flex items-center justify-center gap-1.5 w-full py-1.5 sm:py-2 text-xs font-semibold bg-white/12 text-white hover:bg-white/20 cursor-pointer"
                  >
                    <Check className="w-3.5 h-3.5 text-amber-400" />
                    Selected — Customize
                  </button>
                ) : owned ? (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      game.selectActiveVehicle(v.id);
                    }}
                    className="w-full py-1.5 sm:py-2 text-xs font-semibold bg-stone-200 text-neutral-950 hover:bg-white cursor-pointer"
                  >
                    Equip Vehicle
                  </button>
                ) : (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      game.purchaseVehicle(v.id);
                    }}
                    className="w-full py-1.5 sm:py-2 text-xs font-semibold bg-amber-500 text-neutral-950 hover:bg-amber-400 cursor-pointer font-mono tabular-nums"
                  >
                    Buy · {v.price.toLocaleString()} CR
                  </button>
                )}
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
