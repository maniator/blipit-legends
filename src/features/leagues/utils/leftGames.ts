import { isPlayoffGame } from "@blipit/league";
import type { SeasonGameRecord } from "@feat/league/storage/types";
import { readStored } from "@feat/league/utils/seasonLock";
import { keptLeagueGame } from "@feat/leagues/storage/keptLeagueGame";
import { appLog } from "@shared/utils/logger";

import { getDb } from "@storage/db";

const replayQuestion = (count: number): string =>
  count === 1
    ? "You left a league game partway. Simulating plays it again from the start. Continue?"
    : `You left ${count} league games partway. Simulating plays them again from the start. Continue?`;

interface Simulation {
  seasonId: string;
  /** The team the player manages. Its games are not simulated, and nothing after its next one. */
  userSeasonTeamId: string | null;
  /** The exception: a game of the player's team that is simulated first. */
  ownGameId?: string;
  /** Whether the playoffs of the other teams are played too. */
  withPlayoffs?: boolean;
}

/** The games that the simulate buttons are about to play. */
const gamesToSimulate = (
  games: SeasonGameRecord[],
  { userSeasonTeamId, ownGameId, withPlayoffs = false }: Simulation,
): SeasonGameRecord[] => {
  const isUsers = ({ homeSeasonTeamId, awaySeasonTeamId }: SeasonGameRecord) =>
    [homeSeasonTeamId, awaySeasonTeamId].includes(userSeasonTeamId ?? "");
  const pending = games
    .filter(
      (game) =>
        game.status !== "completed" && (withPlayoffs || isUsers(game) || !isPlayoffGame(game)),
    )
    .sort((a, b) => a.gameDay - b.gameDay || (a.id < b.id ? -1 : 1));
  if (withPlayoffs) {
    // Every game of the others up to the day of the team's next one, whatever its id.
    const ownDay = pending.find(isUsers)?.gameDay ?? Infinity;
    return pending.filter((game) => !isUsers(game) && game.gameDay <= ownDay);
  }
  const next = pending.findIndex((game) => game.id !== ownGameId && isUsers(game));
  return pending.filter(({ id }, i) => id === ownGameId || next === -1 || i < next);
};

/** Asks before a single game is simulated that the player left partway. */
export const mayReplayLeftGame = (seasonGameId: string): boolean =>
  keptLeagueGame(seasonGameId) === null || window.confirm(replayQuestion(1));

/**
 * Asks before games are simulated that the player left partway.
 *
 * @returns False when the player would rather finish them first.
 */
export const mayReplayLeftGames = async (simulation: Simulation): Promise<boolean> => {
  const { seasonId } = simulation;
  try {
    const games = await readStored<SeasonGameRecord>((await getDb()).seasonGames, { seasonId });
    const left = gamesToSimulate(games, simulation).filter(({ id }) => keptLeagueGame(id) !== null);
    return left.length === 0 || window.confirm(replayQuestion(left.length));
  } catch (err) {
    // Simulating reads the same games and reports what is wrong.
    appLog.warn("[leftGames] could not look for games that were left:", err);
    return true;
  }
};
