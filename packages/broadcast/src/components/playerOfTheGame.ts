import type { State } from "@feat/gameplay/context/index";
import { computeBattingStatsFromLogs } from "@shared/utils/stats/computeBattingStatsFromLogs";

import { battingLine, pitcherEntry, pitchingLine, playerName } from "./gameFacts";

export interface TopPerformer {
  name: string;
  line: string;
}

/**
 * Best game on the winning side, from this game's recorded statistics only.
 *
 * Hitters earn total bases + RBI + half a point per walk. Pitchers earn innings + half a point
 * per strikeout, less 1.5 per run and a quarter per baserunner allowed.
 */
export const playerOfTheGame = (state: State): TopPerformer | null => {
  const [away, home] = state.score;
  if (!state.gameOver || away === home) return null;
  const team = away > home ? 0 : 1;

  const hitters = Object.entries(
    computeBattingStatsFromLogs(team, state.playLog, state.strikeoutLog, state.outLog),
  ).map(([id, s]) => ({
    id,
    line: battingLine(s),
    value: s.singles + 2 * s.doubles + 3 * s.triples + 4 * s.homers + s.rbi + s.walks / 2,
  }));
  const pitchers = (state.pitcherGameLog[team] ?? []).map((p) => ({
    id: p.pitcherId,
    line: pitchingLine(pitcherEntry(state, team, p.pitcherId)),
    value:
      p.outsPitched / 3 +
      p.strikeoutsRecorded / 2 -
      1.5 * p.runsAllowed -
      (p.hitsAllowed + p.walksAllowed) / 4,
  }));

  const best = [...hitters, ...pitchers]
    .filter((candidate) => candidate.line !== null)
    .sort((a, b) => b.value - a.value || a.id.localeCompare(b.id))[0];
  return best ? { name: playerName(state, team, best.id), line: best.line! } : null;
};
