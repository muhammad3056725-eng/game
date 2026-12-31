import { ProjectApexGame } from '../game/Game';
import { useApexStore } from '../game/store';

interface PauseMenuProps {
  game: ProjectApexGame;
}

export function PauseMenu({ game }: PauseMenuProps) {
  const hud = useApexStore((s) => s.hud);

  const items = [
    { label: 'Resume', primary: true, action: () => game.setScreen('playing') },
    ...(hud.race.active
      ? [{ label: 'Restart Race', primary: false, action: () => game.restartCurrentRace() }]
      : []),
    { label: 'Reset Car to Road', primary: false, action: () => { game.resetPlayerToRoad(); game.setScreen('playing'); } },
    { label: 'Repair Vehicle', primary: false, action: () => { game.repairActiveVehicle(); game.setScreen('playing'); } },
    { label: 'Garage', primary: false, action: () => game.setScreen('garage') },
    { label: 'Settings', primary: false, action: () => game.setScreen('settings') },
    ...(hud.race.active
      ? [{ label: 'Exit Race to Free Roam', primary: false, action: () => game.exitRaceToFreeRoam() }]
      : []),
    { label: 'Return to Main Menu', primary: false, action: () => { game.exitRaceToFreeRoam(); game.setScreen('menu'); } },
  ];

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/72 p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-sm max-h-full overflow-y-auto apex-scroll bg-[#0c1017] border border-white/12 p-4 sm:p-6 space-y-3 sm:space-y-4 my-auto">
        <div>
          <h2
            className="text-2xl font-bold text-white"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Paused
          </h2>
          <p className="text-xs text-stone-400 mt-1">
            {hud.regionLabel} · {hud.timeLabel}
          </p>
        </div>

        <div className="flex flex-col gap-2">
          {items.map((it) => (
            <button
              key={it.label}
              onClick={(e) => {
                e.currentTarget.blur();
                game.unlockAudio();
                it.action();
              }}
              className={`w-full py-2 sm:py-2.5 px-4 text-sm font-semibold cursor-pointer transition-colors ${
                it.primary
                  ? 'bg-amber-500 text-neutral-950 hover:bg-amber-400'
                  : 'bg-white/6 text-stone-100 hover:bg-white/14 border border-white/8'
              }`}
            >
              {it.label}
            </button>
          ))}
        </div>
      </div>
    </div>
  );
}
