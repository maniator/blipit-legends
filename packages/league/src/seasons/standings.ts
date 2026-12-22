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
import type { SeasonGameRecord, TeamStandingRow } from "./types";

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
