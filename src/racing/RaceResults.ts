import { RaceResultEntry, RaceResultSummary } from '../game/types';
import { RaceEventDef } from './RaceEvent';

export function buildRaceSummary(
  event: RaceEventDef,
  standings: RaceResultEntry[],
  timeMs: number,
  driftScore: number,
  previousBestTimeMs?: number
): RaceResultSummary {
  const playerEntry = standings.find((s) => s.isPlayer) || standings[0];
  const pos = playerEntry ? playerEntry.position : 1;

  // Reward scaling by finish position & race type
  const posMul = pos === 1 ? 1.0 : pos === 2 ? 0.65 : pos === 3 ? 0.45 : 0.25;
  let creditsEarned = Math.round(event.rewardCredits * posMul);
  if (event.type === 'drift') {
    creditsEarned += Math.round(Math.min(event.rewardCredits, driftScore * 1.4));
  } else {
    creditsEarned += Math.round(driftScore * 0.25);
  }
  const xpEarned = Math.round(event.rewardXp * posMul + driftScore * 0.04);
  const newRecord =
    previousBestTimeMs === undefined || timeMs < previousBestTimeMs;

  return {
    eventId: event.id,
    eventName: event.name,
    raceType: event.type,
    playerPosition: pos,
    totalRacers: standings.length,
    timeMs,
    driftScore: Math.round(driftScore),
    creditsEarned,
    xpEarned,
    newRecord,
    standings,
  };
}
