import { Trophy } from 'lucide-react';
import { ProjectApexGame } from '../game/Game';
import { useApexStore } from '../game/store';
import { formatTime } from '../utils/MathUtils';

interface RaceResultsViewProps {
  game: ProjectApexGame;
}

export function RaceResultsView({ game }: RaceResultsViewProps) {
  const result = useApexStore((s) => s.lastResult);
  if (!result) return null;

  return (
    <div className="fixed inset-0 z-40 flex items-center justify-center bg-black/80 p-3 sm:p-4 overflow-y-auto">
      <div className="w-full max-w-lg max-h-full overflow-y-auto apex-scroll bg-[#0d1118] border border-white/14 p-4 sm:p-6 space-y-4 sm:space-y-5 my-auto">
        <div className="flex items-start justify-between gap-4">
          <div>
            <div className="text-xs text-stone-400">{result.eventName}</div>
            <h2
              className="text-3xl font-bold text-white mt-0.5"
              style={{ fontFamily: 'var(--font-display)' }}
            >
              Finished P{result.playerPosition}
              <span className="text-base text-stone-400 ml-1.5">/ {result.totalRacers}</span>
            </h2>
          </div>
          <Trophy
            className={`w-8 h-8 ${
              result.playerPosition === 1 ? 'text-amber-400' : 'text-stone-500'
            }`}
          />
        </div>

        <div className="grid grid-cols-3 gap-3 py-3 border-y border-white/10 font-mono tabular-nums text-xs">
          <div>
            <div className="text-stone-400">Time</div>
            <div className="text-base font-semibold text-white">
              {formatTime(result.timeMs)}
            </div>
            {result.newRecord && <div className="text-[10px] text-amber-400">New Best</div>}
          </div>
          <div>
            <div className="text-stone-400">Drift Score</div>
            <div className="text-base font-semibold text-white">
              {result.driftScore.toLocaleString()}
            </div>
          </div>
          <div>
            <div className="text-stone-400">Rewards</div>
            <div className="text-base font-semibold text-amber-400">
              +{result.creditsEarned.toLocaleString()} CR
            </div>
            <div className="text-[10px] text-stone-300">+{result.xpEarned} XP</div>
          </div>
        </div>

        <div className="space-y-1.5">
          {result.standings.map((entry) => (
            <div
              key={`${entry.position}-${entry.name}`}
              className={`flex items-center justify-between px-3 py-2 text-xs font-mono tabular-nums ${
                entry.isPlayer
                  ? 'bg-amber-500/16 border border-amber-400/50 text-white'
                  : 'bg-white/4 text-stone-300'
              }`}
            >
              <div className="flex items-center gap-3">
                <span className="w-6 font-bold">P{entry.position}</span>
                <span className="font-sans font-medium">{entry.name}</span>
                <span className="hidden sm:inline text-stone-500 font-sans">
                  {entry.vehicleName}
                </span>
              </div>
              <span>{formatTime(entry.timeMs)}</span>
            </div>
          ))}
        </div>

        <div className="grid grid-cols-3 gap-2 pt-2">
          <button
            onClick={() => game.startRaceEvent(result.eventId)}
            className="py-2.5 text-xs font-semibold border border-white/15 text-stone-200 hover:bg-white/10 cursor-pointer"
          >
            Race Again
          </button>
          <button
            onClick={() => game.setScreen('races')}
            className="py-2.5 text-xs font-semibold border border-white/15 text-stone-200 hover:bg-white/10 cursor-pointer"
          >
            All Events
          </button>
          <button
            onClick={() => game.startFreeRoam()}
            className="py-2.5 text-xs font-semibold bg-amber-500 text-neutral-950 hover:bg-amber-400 cursor-pointer"
          >
            Free Roam
          </button>
        </div>
      </div>
    </div>
  );
}
