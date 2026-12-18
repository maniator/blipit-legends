import type { State } from "@feat/gameplay/context/gameStateTypes";
import { resolveGamePlayer } from "@feat/gameplay/context/rosterSelectors";
import {
  type BatterStat,
  computeBattingStatsFromLogs,
} from "@shared/utils/stats/computeBattingStatsFromLogs";
import { countTeamHits } from "@shared/utils/stats/countTeamHits";

/** Hit and out logs are separate. Only display recorded totals, never a guessed sequence. */
export function priorResults(stats?: BatterStat) {
  if (!stats) return;
  const results: string[] = [];
  if (stats.homers) results.push(`${stats.homers} HR`);
  if (stats.triples) results.push(`${stats.triples} triple${stats.triples === 1 ? "" : "s"}`);
  if (stats.doubles) results.push(`${stats.doubles} double${stats.doubles === 1 ? "" : "s"}`);
  if (stats.singles) results.push(`${stats.singles} single${stats.singles === 1 ? "" : "s"}`);
  if (stats.strikeouts) results.push(`${stats.strikeouts} K`);
  if (stats.sacFlies) results.push(`${stats.sacFlies} SF`);
  return results.join(" · ") || undefined;
}

export function inningSummary(state: State, { team, inning }: { team: 0 | 1; inning: number }) {
  if (!state.playLog || !state.inningRuns?.[team]) return;
  const runs = state.inningRuns[team][inning - 1] ?? 0;
  return `${runs} R · ${countTeamHits(state.playLog, { team, inning })} H`;
}

export function finalSummary({ playLog }: State) {
  if (!playLog) return;
  const away = countTeamHits(playLog, { team: 0 });
  const home = countTeamHits(playLog, { team: 1 });
  return `Hits · Away ${away} · Home ${home}`;
}

/** A presentation pick, never a persisted award or pitcher decision. Break
 * ties in recorded order. Missing legacy identities cannot win a named card. */
export function playerOfGame(state: State, team: 0 | 1) {
  let best: { name: string; line: string; rating: number } | undefined;
  function consider(id: string, rating: number, line: string) {
    if (!id || rating <= (best?.rating ?? 0)) return;
    const name = resolveGamePlayer(state, team, id).name;
    if (name) best = { name, rating, line };
  }
  const batting = computeBattingStatsFromLogs(
    team,
    state.playLog ?? [],
    state.strikeoutLog ?? [],
    state.outLog ?? [],
  );
  for (const [id, b] of Object.entries(batting)) {
    const bases = b.singles + 2 * b.doubles + 3 * b.triples + 4 * b.homers;
    const line = [`${b.hits} for ${b.atBats}`];
    if (b.homers) line.push(`${b.homers} HR`);
    if (b.rbi) line.push(`${b.rbi} RBI`);
    if (b.walks) line.push(`${b.walks} BB`);
    consider(id, bases + b.rbi + b.walks * 0.5, line.join(" · "));
  }
  for (const p of state.pitcherGameLog?.[team] ?? []) {
    if (!p.outsPitched) continue;
    const innings = Math.floor(p.outsPitched / 3);
    const rating =
      p.outsPitched / 3 + p.strikeoutsRecorded * 0.35 - p.runsAllowed * 1.5 - p.walksAllowed * 0.25;
    consider(
      p.pitcherId,
      rating,
      `${innings}.${p.outsPitched % 3} IP · ${p.strikeoutsRecorded} K · ${p.runsAllowed} R`,
    );
  }
  return best;
}
