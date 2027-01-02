import { Car, ChevronRight, Flag, MapPin, Settings, Trophy, Wrench } from 'lucide-react';
import { useApexStore } from '../game/store';
import { ProjectApexGame } from '../game/Game';
import { MAP_DEFS, MAP_LIST } from '../game/GameConfig';
import { getVehicleSpec } from '../vehicles/VehicleRegistry';

interface MainMenuProps {
  game: ProjectApexGame;
}

export function MainMenu({ game }: MainMenuProps) {
  const profile = useApexStore((s) => s.profile);
  const activeSpec = getVehicleSpec(profile?.activeVehicleId || 'apex-valkyrie');
  const selectedMapId = profile?.settings?.selectedMapId ?? 'passo-sera';
  const selectedMap = MAP_DEFS[selectedMapId];

  const menuActions = [
    {
      label: 'Free Roam',
      desc: `Launch into ${selectedMap.name} (${selectedMap.sizeLabel})`,
      icon: ChevronRight,
      primary: true,
      onClick: () => game.startFreeRoam(),
    },
    {
      label: 'Street Racing',
      desc: 'Sprints, circuits, drift, drag, and time trials',
      icon: Flag,
      primary: false,
      onClick: () => game.setScreen('races'),
    },
    {
      label: 'Garage',
      desc: 'Customize paint, aero, wheels, and upgrades',
      icon: Wrench,
      primary: false,
      onClick: () => game.setScreen('garage'),
    },
    {
      label: 'Car Collection',
      desc: 'Inspect and acquire performance vehicles',
      icon: Car,
      primary: false,
      onClick: () => game.setScreen('collection'),
    },
    {
      label: 'Settings',
      desc: 'Graphics, handling, weather, time, and audio',
      icon: Settings,
      primary: false,
      onClick: () => game.setScreen('settings'),
    },
  ];

  return (
    <div className="fixed inset-0 z-20 flex flex-col justify-between overflow-y-auto overscroll-contain">
      {/* Subtle directional gradient scrim so left menu stays crisp over 3D car */}
      <div className="fixed inset-0 bg-gradient-to-r from-[#07090d]/92 via-[#07090d]/45 to-transparent pointer-events-none" />

      {/* Top subtle bar */}
      <div className="relative z-10 flex items-center justify-between gap-3 px-4 py-3 sm:px-10 sm:py-5 [@media(max-height:460px)]:py-2 shrink-0">
        <div className="flex items-center gap-3">
          <span
            className="text-base sm:text-xl font-bold tracking-[0.14em] text-stone-100 whitespace-nowrap"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            PROJECT APEX
          </span>
        </div>

        {profile && (
          <div className="flex items-center gap-2 sm:gap-5 text-xs sm:text-sm text-stone-300 tabular-nums font-mono min-w-0 max-w-[55vw] justify-end" style={{paddingRight:"env(safe-area-inset-right)"}}>
            <span className="hidden min-[380px]:inline">LVL {profile.level}</span>
            <span className="hidden min-[380px]:inline text-stone-600" aria-hidden="true">/</span>
            <span className="text-amber-400 font-semibold">{profile.credits.toLocaleString()} CR</span>
            <span className="hidden sm:inline text-stone-600" aria-hidden="true">/</span>
            <span className="hidden sm:inline text-stone-300 truncate max-w-[22vw]">{activeSpec.name}</span>
          </div>
        )}
      </div>

      {/* Left vertical navigation stack leaving right 60% unobstructed for 3D car */}
      <div className="relative z-10 flex flex-col gap-1.5 sm:gap-2 px-4 pb-4 sm:px-10 sm:pb-12 [@media(max-height:460px)]:pb-3 max-w-sm sm:max-w-md w-full shrink-0">
        <div className="mb-1.5 sm:mb-4 [@media(max-height:460px)]:mb-1">
          <h1
            className="text-2xl sm:text-5xl [@media(max-height:460px)]:text-2xl font-bold tracking-tight text-white leading-[1.05]"
            style={{ fontFamily: 'var(--font-display)', textWrap: 'balance' }}
          >
            {selectedMap.name}
          </h1>
          <p className="mt-1 sm:mt-2 text-xs sm:text-sm text-stone-300 max-w-sm [@media(max-height:460px)]:hidden">
            {selectedMap.tagline}
          </p>
        </div>

        <div className="mb-1.5 flex flex-col gap-1">
          <div className="flex items-center gap-1.5 text-[10px] sm:text-[11px] uppercase tracking-[0.14em] text-stone-400">
            <MapPin className="w-3 h-3 text-amber-400" />
            Select Map
          </div>
          <div className="grid grid-cols-3 gap-1">
            {MAP_LIST.map((m) => {
              const active = m.id === selectedMapId;
              return (
                <button
                  key={m.id}
                  onClick={() => void game.switchMap(m.id)}
                  className={`px-2 py-1.5 text-left border transition-colors cursor-pointer ${
                    active
                      ? 'bg-amber-500/20 border-amber-400 text-white'
                      : 'bg-[#0e1219]/85 border-white/10 text-stone-300 hover:border-white/30'
                  }`}
                >
                  <div className="text-[11px] font-semibold truncate">{m.name.split(' ')[0]}</div>
                  <div className="text-[9px] text-stone-400 tabular-nums truncate">{m.sizeLabel}</div>
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-1.5 sm:gap-2">
          {menuActions.map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.label}
                onClick={item.onClick}
                className={`group flex items-center justify-between w-full px-3.5 py-2 sm:px-4 sm:py-3.5 [@media(max-height:460px)]:py-1.5 text-left transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-amber-400 ${
                  item.primary
                    ? 'bg-amber-500 text-neutral-950 hover:bg-amber-400'
                    : 'bg-[#0e1219]/88 text-stone-100 border border-white/10 hover:border-amber-400/60 hover:bg-[#151b26]/95'
                }`}
              >
                <div className="min-w-0">
                  <div
                    className={`text-xs sm:text-base font-semibold tracking-wide whitespace-nowrap ${
                      item.primary ? 'text-neutral-950' : 'text-stone-100'
                    }`}
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {item.label}
                  </div>
                  <div
                    className={`text-[11px] sm:text-xs truncate [@media(max-height:460px)]:hidden ${
                      item.primary ? 'text-neutral-900/80' : 'text-stone-400'
                    }`}
                  >
                    {item.desc}
                  </div>
                </div>
                <Icon
                  className={`w-4 h-4 shrink-0 transition-transform group-hover:translate-x-0.5 ${
                    item.primary ? 'text-neutral-950' : 'text-amber-400'
                  }`}
                />
              </button>
            );
          })}
        </div>

        <div className="mt-1.5 sm:mt-3 flex items-center justify-between text-[11px] sm:text-xs text-stone-400">
          <div className="flex items-center gap-2 sm:gap-3 tabular-nums">
            <Trophy className="w-3.5 h-3.5 text-amber-400/80" />
            <span>
              {Object.keys(profile?.completedRaces || {}).length} Events Cleared
            </span>
            <span aria-hidden="true">·</span>
            <span>3 Maps · {profile?.discoveredRegions.length || 1}/7 Regions</span>
          </div>
          <button
            onClick={() => game.setScreen('credits')}
            className="text-stone-400 hover:text-stone-100 underline-offset-4 hover:underline cursor-pointer whitespace-nowrap"
          >
            Credits
          </button>
        </div>
      </div>
    </div>
  );
}
