import { ArrowLeft, Flag, Play } from 'lucide-react';
import { useState } from 'react';
import { ProjectApexGame } from '../game/Game';
import { REGION_INFO } from '../game/GameConfig';
import { useApexStore } from '../game/store';
import { RaceType, RegionId } from '../game/types';
import { RACE_EVENTS } from '../racing/RaceEvent';
import { formatTime } from '../utils/MathUtils';

interface RaceSelectProps {
  game: ProjectApexGame;
}

const TYPE_LABELS: Record<RaceType, string> = {
  sprint: 'Sprint',
  circuit: 'Circuit',
  checkpoint: 'Checkpoint',
  timeTrial: 'Time Trial',
  drift: 'Drift',
  drag: 'Drag',
};

export function RaceSelect({ game }: RaceSelectProps) {
  const profile = useApexStore((s) => s.profile);
  const [regionFilter, setRegionFilter] = useState<'all' | RegionId>('all');

  const events =
    regionFilter === 'all'
      ? RACE_EVENTS
      : RACE_EVENTS.filter((e) => e.region === regionFilter);

  return (
    <div className="fixed inset-0 z-30 flex flex-col bg-[#080a0f]/92 text-stone-100">
      <header className="flex items-center justify-between gap-3 px-4 sm:px-6 py-3 sm:py-4 border-b border-white/10 shrink-0">
        <div className="flex items-center gap-2 sm:gap-4 min-w-0">
          <button
            onClick={() => game.setScreen('menu')}
            className="flex items-center gap-2 px-2.5 sm:px-3 py-2 text-xs font-medium text-stone-300 border border-white/12 hover:border-amber-400/60 hover:text-white cursor-pointer whitespace-nowrap shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            Back
          </button>
          <h2
            className="text-base sm:text-xl font-bold tracking-wide text-white truncate"
            style={{ fontFamily: 'var(--font-display)' }}
          >
            Street Racing Events
          </h2>
        </div>

        <div className="hidden min-[400px]:block text-sm font-mono tabular-nums text-amber-400 font-semibold whitespace-nowrap shrink-0">
          {(profile?.credits || 0).toLocaleString()} CR
        </div>
      </header>

      <div className="flex items-center gap-1 px-4 sm:px-6 py-3 border-b border-white/8 overflow-x-auto shrink-0">
        {(['all', 'downtown', 'futuristic', 'industrial', 'coastal', 'mountain', 'desert', 'countryside'] as const).map(
          (reg) => (
            <button
              key={reg}
              onClick={() => setRegionFilter(reg)}
              className={`px-3 py-1.5 text-xs font-medium transition-colors cursor-pointer whitespace-nowrap shrink-0 ${
                regionFilter === reg
                  ? 'bg-amber-500 text-neutral-950'
                  : 'text-stone-300 hover:text-white hover:bg-white/8'
              }`}
            >
              {reg === 'all' ? 'All Regions' : REGION_INFO[reg].label}
            </button>
          )
        )}
      </div>

      <main className="flex-1 min-h-0 overflow-y-auto apex-scroll p-4 sm:p-6">
        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4 max-w-6xl mx-auto">
          {events.map((ev) => {
            const rec = profile?.completedRaces[ev.id];
            const regInfo = REGION_INFO[ev.region];
            return (
              <div
                key={ev.id}
                className="flex flex-col justify-between p-5 bg-[#10141c] border border-white/10 hover:border-amber-400/50 transition-colors"
              >
                <div>
                  <div className="flex items-center justify-between text-xs text-stone-400 mb-2">
                    <span>{regInfo.label}</span>
                    <span>
                      {TYPE_LABELS[ev.type]}
                      {ev.laps > 1 ? ` · ${ev.laps} Laps` : ''}
                    </span>
                  </div>
                  <h3
                    className="text-lg font-semibold text-white mb-1.5"
                    style={{ fontFamily: 'var(--font-display)' }}
                  >
                    {ev.name}
                  </h3>
                  <p className="text-xs text-stone-400 leading-relaxed mb-4">
                    {ev.description}
                  </p>
                </div>

                <div className="pt-3 border-t border-white/8 flex items-center justify-between gap-3">
                  <div className="text-xs font-mono tabular-nums space-y-0.5">
                    <div className="text-amber-400 font-semibold">
                      +{ev.rewardCredits.toLocaleString()} CR
                    </div>
                    <div className="text-stone-400">
                      {rec
                        ? `Best ${formatTime(rec.bestTimeMs)} · P${rec.bestPosition}`
                        : `Target ${formatTime(ev.targetTimeMs)}`}
                    </div>
                  </div>
                  <button
                    onClick={() => game.startRaceEvent(ev.id)}
                    className="flex items-center gap-2 px-4 py-2 text-xs font-semibold bg-amber-500 text-neutral-950 hover:bg-amber-400 cursor-pointer whitespace-nowrap shrink-0"
                  >
                    <Play className="w-3.5 h-3.5 fill-current" />
                    Start Race
                  </button>
                </div>
              </div>
            );
          })}
        </div>

        {events.length === 0 && (
          <div className="flex flex-col items-center justify-center py-20 text-stone-400 text-sm">
            <Flag className="w-6 h-6 mb-2" />
            No events match this filter.
          </div>
        )}
      </main>
    </div>
  );
}
