import { ProjectApexGame } from '../game/Game';
import { useApexStore } from '../game/store';
import { CAREER_CHAPTERS, getRaceEvent } from '../racing/RaceEvent';
import { ACHIEVEMENTS, COLLECTIBLES, dailyChallenge } from '../features/ProgressionExtras';

export function Career({ game }: { game: ProjectApexGame }) {
  const profile = useApexStore((s) => s.profile);
  const daily = dailyChallenge();
  const shards = profile?.collectibles?.length ?? 0;
  const unlocked = new Set(profile?.achievements ?? []);
  return (
    <div className="fixed inset-0 z-30 overflow-y-auto bg-[#07090d]/94 p-4 sm:p-8">
      <div className="mx-auto max-w-3xl space-y-5">
        <div className="flex items-center justify-between">
          <h2 className="text-2xl font-bold text-white" style={{ fontFamily: 'var(--font-display)' }}>Career</h2>
          <button className="text-stone-300 hover:text-white text-sm" onClick={() => game.setScreen('menu')}>← Menu</button>
        </div>
        <div className="border border-amber-400/40 bg-amber-400/10 p-3 text-sm text-amber-100">
          Daily challenge ({daily.dateKey}): {daily.label} — reward {daily.credits.toLocaleString()} CR
          {profile?.dailyClaimed === daily.dateKey ? ' · claimed ✓' : ''}
        </div>
        <div className="text-sm text-stone-300">Apex shards: {shards}/{COLLECTIBLES.length} · Achievements: {unlocked.size}/{ACHIEVEMENTS.length}</div>
        {CAREER_CHAPTERS.map((ch) => (
          <section key={ch.id} className="border border-white/10 bg-white/5 p-4">
            <h3 className="font-semibold text-white">{ch.title}</h3>
            <p className="text-xs text-stone-400">{ch.subtitle} Rival: {ch.rivalName} — {ch.rivalTagline} Chapter reward {ch.rewardCredits.toLocaleString()} CR.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {ch.eventIds.map((id) => {
                const ev = getRaceEvent(id);
                const done = !!profile?.completedRaces[id];
                return (
                  <button key={id} onClick={() => game.startRaceEvent(id)}
                    className={`px-3 py-1.5 text-xs font-semibold ${done ? 'bg-emerald-600 text-white' : 'bg-white/10 text-stone-100 hover:bg-amber-500 hover:text-neutral-950'}`}>
                    {done ? '✓ ' : ''}{ev?.name ?? id}
                  </button>
                );
              })}
            </div>
          </section>
        ))}
        <section className="border border-white/10 bg-white/5 p-4">
          <h3 className="font-semibold text-white mb-2">Achievements</h3>
          <ul className="grid sm:grid-cols-2 gap-1 text-xs">
            {ACHIEVEMENTS.map((a) => (
              <li key={a.id} className={unlocked.has(a.id) ? 'text-emerald-300' : 'text-stone-400'}>
                {unlocked.has(a.id) ? '✓' : '○'} {a.label} — {a.desc} (+{a.credits.toLocaleString()} CR)
              </li>
            ))}
          </ul>
        </section>
      </div>
    </div>
  );
}
