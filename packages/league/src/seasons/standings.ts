/**
 * Pure season standings derivation — no DB access.
 *
 * Derives per-team standings from completed SeasonGameRecord rows.
 * Aggregates wins, losses, ties, and run differential, then sorts by winPct
 * (wins + 0.5 × ties) / gamesPlayed. `tieBreaks.ts` settles equal records, by the rules the
 * season started with.
 *
 * Caller is responsible for loading the completed games from RxDB and passing
 * them here. This function is intentionally a pure transform.
 */
import { isFinalGame } from "./finalGames";
import { finalScoreOf } from "./finalScore";
import { rankTiedTeams } from "./tieBreaks";
import type { SeasonGameRecord, TeamStandingRow, TieBreak } from "./types";

/**
 * Derives sorted standings from a list of completed season games.
 *
 * @param completedGames - Only rows with status === 'completed' contribute.
 *   Games with null/undefined boxscore are skipped, and so are the games of the final.
 * @param seasonTeamIds - All season team IDs in the league. Teams with no games
 *   appear at the bottom with 0–0 records.
 * @param rulesetVersion - The one the season started with: older seasons break ties their own way.
 */
export function deriveStandings(
  completedGames: SeasonGameRecord[],
  seasonTeamIds: string[],
  rulesetVersion: number,
): TeamStandingRow[] {
  return rankTeams(countRecords(completedGames, seasonTeamIds), completedGames, rulesetVersion);
}

/** The record of each team, in the order of the ids. The games of the final don't count. */
export function countRecords(
  completedGames: SeasonGameRecord[],
  seasonTeamIds: string[],
): TeamStandingRow[] {
  const rows = new Map<string, TeamStandingRow>();

  // Initialize all teams with zeroed records.
  for (const id of seasonTeamIds) {
    rows.set(id, { seasonTeamId: id, wins: 0, losses: 0, ties: 0, winPct: 0, runDifferential: 0 });
  }

  for (const game of completedGames.filter((game) => !isFinalGame(game))) {
    const score = finalScoreOf(game);
    if (!score) continue;
    const { homeScore, awayScore } = score;

    const home = rows.get(game.homeSeasonTeamId);
    const away = rows.get(game.awaySeasonTeamId);
    if (!home || !away) continue;

    const diff = homeScore - awayScore;

    if (homeScore > awayScore) {
      home.wins++;
      away.losses++;
    } else if (awayScore > homeScore) {
      away.wins++;
      home.losses++;
    } else {
      home.ties++;
      away.ties++;
    }

    home.runDifferential += diff;
    away.runDifferential -= diff;
  }

  return [...rows.values()].map((row) => {
    const gamesPlayed = row.wins + row.losses + row.ties;
    const winPct = gamesPlayed > 0 ? (row.wins + 0.5 * row.ties) / gamesPlayed : 0;
    return { ...row, winPct };
  });
}

/** Puts records in order. Only the teams in `records` are compared when some are level. */
export function rankTeams(
  records: TeamStandingRow[],
  completedGames: SeasonGameRecord[],
  rulesetVersion: number,
): TeamStandingRow[] {
  const regularGames = completedGames.filter((game) => !isFinalGame(game));
  const winPcts = [...new Set(records.map(({ winPct }) => winPct))].sort((a, b) => b - a);
  return winPcts.flatMap((winPct) =>
    rankTiedTeams(
      records.filter((row) => row.winPct === winPct),
      regularGames,
      rulesetVersion,
    ),
  );
}

export interface TitleRace {
  champion: TeamStandingRow;
  /** Second place, best first: more than one team when they had the same record. */
  rivals: TeamStandingRow[];
  gamesAhead: number;
  /** What put the champion first. */
  decidedBy: "record" | TieBreak;
}

/**
 * How the standings chose the champion. Null when they didn't: the champion isn't first in them, or
 * there was nobody to beat.
 *
 * @param standings - As `deriveStandings` sorted them.
 */
export function titleRace(
  [first, ...others]: TeamStandingRow[],
  championTeamId: string,
): TitleRace | null {
  if (first?.seasonTeamId !== championTeamId || others.length === 0) return null;
  const [second] = others;
  // Older seasons don't say what settled a tie. Theirs went by run differential first.
  const tieBreak =
    first.wonTieBy ??
    (first.runDifferential === second.runDifferential ? "coin-flip" : "run-differential");
  return {
    champion: first,
    rivals: others.filter(({ winPct }) => winPct === second.winPct),
    gamesAhead: (first.wins - second.wins + second.losses - first.losses) / 2,
    decidedBy: first.winPct === second.winPct ? tieBreak : "record",
  };
}
