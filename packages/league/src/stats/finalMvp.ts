import { totalBattingByPlayer, totalPitchingByPlayer } from "./careers";
import type {
  BatterGameStatRecord,
  PitcherGameStatRecord,
  TeamCareerBattingStatsRow,
  TeamCareerPitchingStatsRow,
} from "./types";

export interface FinalMvp {
  playerId: string;
  name: string;
  /** What they did in the final. Null for a side of the game they had no part in. */
  batting: TeamCareerBattingStatsRow | null;
  pitching: TeamCareerPitchingStatsRow | null;
}

/** Total bases, runs driven in, and half a point for a walk. */
const battingPoints = (row: TeamCareerBattingStatsRow): number =>
  row.singles + 2 * row.doubles + 3 * row.triples + 4 * row.homers + row.rbi + row.walks / 2;

/**
 * An inning is worth a point and a strikeout half of one, while an earned run costs two. A strong
 * start (seven innings, one run, eight strikeouts) is worth 9, about a home run and five runs
 * driven in.
 */
const pitchingPoints = (row: TeamCareerPitchingStatsRow): number =>
  row.outsPitched / 3 + row.strikeoutsRecorded / 2 + 2 * row.saves - 2 * row.earnedRuns;

/**
 * The most valuable player of a final, always one of the winners. Equal points go by the player's
 * id, so that the answer is the same on every visit.
 *
 * @param batters The stat lines of the final's games, of both teams.
 * @param winner Team id of the winners, as the stat lines have it.
 */
export function finalMvp(
  batters: BatterGameStatRecord[],
  pitchers: PitcherGameStatRecord[],
  winner: string,
): FinalMvp | null {
  const isWinner = ({ teamId }: { teamId: string }) => teamId === winner;
  const batting = new Map(
    totalBattingByPlayer(batters.filter(isWinner)).map((row) => [row.playerId, row]),
  );
  const pitching = new Map(
    totalPitchingByPlayer(pitchers.filter(isWinner)).map((row) => [row.playerId, row]),
  );

  const candidates = [...new Set([...batting.keys(), ...pitching.keys()])].map((playerId) => {
    const bat = batting.get(playerId) ?? null;
    const arm = pitching.get(playerId) ?? null;
    return {
      points: (bat ? battingPoints(bat) : 0) + (arm ? pitchingPoints(arm) : 0),
      player: { playerId, name: (bat ?? arm)!.nameAtGameTime, batting: bat, pitching: arm },
    };
  });
  candidates.sort(
    (a, b) => b.points - a.points || (a.player.playerId < b.player.playerId ? -1 : 1),
  );
  return candidates[0]?.player ?? null;
}
