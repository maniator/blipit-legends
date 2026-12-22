import type { PitcherLogEntry, State } from "@feat/gameplay/context/index";
import { resolveBatterPlayerId } from "@feat/gameplay/context/resolveBatterPlayerId";
import type { BatterStat } from "@shared/utils/stats/computeBattingStatsFromLogs";
import {
  computeBattingStatsFromLogs,
  emptyBatterStat,
} from "@shared/utils/stats/computeBattingStatsFromLogs";

import type { SpokenPlayer, SpokenTeam } from "./names";
import { spokenPlayer, spokenTeam } from "./names";

/** Everything the booth may say about one moment, read straight from a state snapshot. */
export interface BoothView {
  state: State;
  batting: 0 | 1;
  fielding: 0 | 1;
  teams: [SpokenTeam, SpokenTeam];
  batter: SpokenPlayer;
  /** Null when the save does not know who is pitching. */
  pitcher: SpokenPlayer | null;
  pitcherId: string | null;
  /** Batter's line so far today. */
  line: BatterStat;
  pitcherLine: PitcherLogEntry | null;
  pitches: number;
  /** Batting team's score minus fielding team's. */
  margin: number;
  runnersOn: number;
  scoringPosition: boolean;
  late: boolean;
}

export const activePitcherId = (state: State, team: 0 | 1): string | null =>
  state.rosterPitchers[team]?.[state.activePitcherIdx[team] ?? 0] ?? null;

export const teamHits = (state: State, team: 0 | 1): number =>
  Object.values(battingLines(state, team)).reduce((sum, s) => sum + s.hits, 0);

export const battingLines = (state: State, team: 0 | 1): Record<string, BatterStat> =>
  computeBattingStatsFromLogs(team, state.playLog, state.strikeoutLog, state.outLog);

export const buildView = (state: State): BoothView => {
  const batting = state.atBat;
  const fielding = (1 - batting) as 0 | 1;
  const batterId = resolveBatterPlayerId(state, batting, state.batterIndex[batting]);
  const pitcherId = activePitcherId(state, fielding);
  const appearances = state.pitcherGameLog[fielding] ?? [];
  const current = appearances[appearances.length - 1];
  return {
    state,
    batting,
    fielding,
    teams: [spokenTeam(state.teamLabels[0]), spokenTeam(state.teamLabels[1])],
    batter: spokenPlayer(state, batting, batterId),
    pitcher: pitcherId ? spokenPlayer(state, fielding, pitcherId) : null,
    pitcherId,
    line: battingLines(state, batting)[batterId] ?? emptyBatterStat(),
    pitcherLine: current && current.pitcherId === pitcherId ? current : null,
    pitches: state.pitcherPitchCount[fielding] ?? 0,
    margin: state.score[batting] - state.score[fielding],
    runnersOn: state.baseLayout.filter(Boolean).length,
    scoringPosition: Boolean(state.baseLayout[1] || state.baseLayout[2]),
    late: state.inning >= 7,
  };
};

/** 0–1: how much rides on the next pitch. Known before it is thrown, so it gives nothing away. */
export const leverage = (view: BoothView): number => {
  const { state } = view;
  const close = Math.max(0, 1 - Math.abs(view.margin) / 5);
  const inning = Math.min(1, state.inning / 9);
  const traffic = view.runnersOn * 0.12 + (view.scoringPosition ? 0.15 : 0);
  const twoOuts = view.scoringPosition && state.outs === 2 ? 0.08 : 0;
  return Math.min(1, close * (0.12 + 0.42 * inning * inning + traffic) + twoOuts);
};

/** Biggest hole a team has been in, from the inning-by-inning line. */
export const largestDeficit = (state: State, team: 0 | 1): number => {
  let own = 0;
  let other = 0;
  let worst = 0;
  const innings = Math.max(state.inningRuns[0].length, state.inningRuns[1].length);
  for (let i = 0; i < innings; i++) {
    for (const side of [0, 1] as const) {
      const runs = state.inningRuns[side][i] ?? 0;
      if (side === team) own += runs;
      else other += runs;
      worst = Math.max(worst, other - own);
    }
  }
  return worst;
};
