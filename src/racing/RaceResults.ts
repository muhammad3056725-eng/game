import { RaceResultEntry, RaceResultSummary } from '../game/types';
import { RaceEventDef } from './RaceEvent';

// Hard ceilings so a runaway drift score (or corrupt event data) can
// never mint unbounded credits/XP in a single race.
const MAX_EVENT_CREDITS = 100_000;
const MAX_EVENT_XP = 5_000;
const MAX_DRIFT_SCORE = 1_000_000;

function clampFinite(raw: number, min: number, max: number, fallback = 0): number {
  return Number.isFinite(raw) ? Math.max(min, Math.min(max, raw)) : fallback;
}

export function buildRaceSummary(
  event: RaceEventDef,
  standings: RaceResultEntry[],
  timeMs: number,
  driftScore: number,
  previousBestTimeMs?: number
): RaceResultSummary {
  const playerEntry = standings.find((s) => s.isPlayer) || standings[0];
  const rawPos = playerEntry ? playerEntry.position : 1;
  const pos = Math.floor(
    clampFinite(rawPos, 1, Math.max(1, standings.length), 1)
  );

  const rewardCredits = clampFinite(event.rewardCredits, 0, MAX_EVENT_CREDITS);
  const rewardXp = clampFinite(event.rewardXp, 0, MAX_EVENT_XP);
  const safeDrift = clampFinite(driftScore, 0, MAX_DRIFT_SCORE);
  const safeTimeMs = clampFinite(timeMs, 0, 3_600_000);

  // Reward scaling by finish position & race type, with the drift bonus
  // capped relative to the event reward on every race type. Previously
  // only drift-event credits were capped: non-drift credits and all XP
  // scaled linearly with an unbounded drift score.
  const posMul = pos === 1 ? 1.0 : pos === 2 ? 0.65 : pos === 3 ? 0.45 : 0.25;
  const isDrift = event.type === 'drift';
  const driftCreditCap = rewardCredits * (isDrift ? 1.0 : 0.25);
  const driftCredits = Math.min(driftCreditCap, safeDrift * (isDrift ? 1.4 : 0.25));
  const creditsEarned = Math.round(rewardCredits * posMul + driftCredits);

  const driftXpCap = rewardXp * (isDrift ? 0.5 : 0.25);
  const xpEarned = Math.round(rewardXp * posMul + Math.min(driftXpCap, safeDrift * 0.04));

  const prevBest =
    previousBestTimeMs !== undefined &&
    Number.isFinite(previousBestTimeMs) &&
    previousBestTimeMs > 0
      ? previousBestTimeMs
      : undefined;
  const newRecord = prevBest === undefined || safeTimeMs < prevBest;

  return {
    eventId: event.id,
    eventName: event.name,
    raceType: event.type,
    playerPosition: pos,
    totalRacers: standings.length,
    timeMs: safeTimeMs,
    driftScore: Math.round(safeDrift),
    creditsEarned,
    xpEarned,
    newRecord,
    standings,
  };
}
