import type { State } from "@feat/gameplay/context/gameStateTypes";
import type { BatterStat } from "@shared/utils/stats/computeBattingStatsFromLogs";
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
