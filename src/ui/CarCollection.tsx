import { ArrowLeft, Check } from 'lucide-react';
import { ProjectApexGame } from '../game/Game';
import { useApexStore } from '../game/store';
import { getVehicleBaseStats, VEHICLE_REGISTRY } from '../vehicles/VehicleRegistry';

interface CarCollectionProps {
  game: ProjectApexGame;
}

export function CarCollection({ game }: CarCollectionProps) {
  const profile = useApexStore((s) => s.profile);
  const selectedId = useApexStore((s) => s.selectedGarageVehicleId);
  if (!profile) return null;

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between pointer-events-none">
      <header className="pointer-events-auto flex items-center justify-between gap-4 px-6 py-4 bg-[#0a0d12]/88 border-b border-white/10">
        <div className="flex items-center gap-3">
          <button
            onClick={() => game.setScreen('menu')}
            className="flex items-center gap-2 px-3 py-1.5 text-xs font-medium text-stone-200 border border-white/12 hover:border-amber-400/60 cursor-pointer whitespace-nowrap"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Menu
          </button>
          <h2
            className="text-lg font-bold text-white whitespace-nowrap"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Car Collection
          </h2>
        </div>

        <div className="text-sm font-mono tabular-nums text-amber-400 font-semibold whitespace-nowrap">
          {profile.credits.toLocaleString()} CR
        </div>
      </header>

      <div className="pointer-events-auto bg-[#090c12]/92 border-t border-white/10 px-4 py-4 overflow-x-auto apex-scroll">
        <div className="flex gap-3 min-w-max mx-auto max-w-6xl">
          {VEHICLE_REGISTRY.map((v) => {
            const owned = profile.ownedVehicles.includes(v.id);
            const active = profile.activeVehicleId === v.id;
            const viewing = selectedId === v.id;
            const stats = getVehicleBaseStats(v.id);
            return (
              <div
                key={v.id}
                onClick={() => game.rebuildGarageVehicle(v.id)}
                className={`w-60 p-4 border cursor-pointer transition-colors flex flex-col justify-between ${
                  viewing
                    ? 'bg-[#151b26] border-amber-400'
                    : 'bg-[#0e1219] border-white/10 hover:border-white/30'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between text-[11px] text-stone-400 mb-1">
                    <span>{v.category}</span>
                    <span>{v.drivetrain}</span>
                  </div>
                  <div
                    className="text-base font-semibold text-white"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {v.name}
                  </div>
                  <div className="text-xs text-stone-400 mb-3">
                    {v.manufacturer} · {stats.powerHp} HP · {stats.topSpeedKmh} km/h
                  </div>
                </div>

                {active ? (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      game.setScreen('garage');
                    }}
                    className="flex items-center justify-center gap-1.5 w-full py-2 text-xs font-semibold bg-white/12 text-white hover:bg-white/20 cursor-pointer"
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
                    className="w-full py-2 text-xs font-semibold bg-stone-200 text-neutral-950 hover:bg-white cursor-pointer"
                  >
                    Equip Vehicle
                  </button>
                ) : (
                  <button
                    onClick={(e) => {
                      e.stopPropagation();
                      game.purchaseVehicle(v.id);
                    }}
                    className="w-full py-2 text-xs font-semibold bg-amber-500 text-neutral-950 hover:bg-amber-400 cursor-pointer font-mono tabular-nums"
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
