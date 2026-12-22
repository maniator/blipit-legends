import type { SeasonGameRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import { readStored } from "@feat/league/utils/seasonLock";

import type { BallgameDb } from "@storage/db";
import type { ExhibitionGameSetup, SeasonRecord } from "@storage/types";

import { buildSeasonGameSetup } from "./buildSeasonGameSetup";

interface Matchup {
  seasonId: string;
  awayName: string;
  homeName: string;
}

/** What can be done with a league game right now. Only an open one may be played. */
export type LeagueGame =
  | { status: "unknown" }
  | (Matchup & { status: "finished"; awayScore: number; homeScore: number })
  | (Matchup & { status: "season_over" })
  | (Matchup & { status: "not_yet"; day: number })
  /** `playersSide` is the side of the team the player manages this season, if it plays here. */
  | (Matchup & { status: "open"; playersSide: 0 | 1 | null });

const teamName = ({ rosterSnapshot, customTeamId }: SeasonTeamRecord): string => {
  const { city, name } = rosterSnapshot as { city?: string; name?: string };
  return [city, name ?? customTeamId].filter(Boolean).join(" ");
};

const loadRecords = async (db: BallgameDb, seasonGameId: string) => {
  // From the disk, because another tab may have finished the game or ended the season.
  const [game] = await readStored<SeasonGameRecord>(db.seasonGames, { id: seasonGameId });
  if (!game) return null;
  const [season] = await readStored<SeasonRecord>(db.seasons, { id: game.seasonId });
  const teams = await db.seasonTeams
    .findByIds([game.awaySeasonTeamId, game.homeSeasonTeamId])
    .exec();
  const away = teams.get(game.awaySeasonTeamId)?.toJSON() as SeasonTeamRecord | undefined;
  const home = teams.get(game.homeSeasonTeamId)?.toJSON() as SeasonTeamRecord | undefined;
  return season && away && home ? { game, season, away, home } : null;
};

export const loadLeagueGame = async (db: BallgameDb, seasonGameId: string): Promise<LeagueGame> => {
  const records = await loadRecords(db, seasonGameId);
  if (!records) return { status: "unknown" };
  const { game, season, away, home } = records;
  const matchup = { seasonId: season.id, awayName: teamName(away), homeName: teamName(home) };

  if (game.status === "completed") {
    const { awayScore = 0, homeScore = 0 } = (game.boxscore ?? {}) as Record<
      string,
      number | undefined
    >;
    return { ...matchup, status: "finished", awayScore, homeScore };
  }
  if (season.status !== "active") return { ...matchup, status: "season_over" };
  if (game.gameDay > season.currentGameDay) {
    return { ...matchup, status: "not_yet", day: game.gameDay + 1 };
  }
  const { userCustomTeamId } = season;
  const isPlayers = (team: SeasonTeamRecord) =>
    userCustomTeamId != null && team.customTeamId === userCustomTeamId;
  return {
    ...matchup,
    status: "open",
    playersSide: isPlayers(home) ? 1 : isPlayers(away) ? 0 : null,
  };
};

/** Everything `Game` needs to start this league game. */
export const setUpLeagueGame = async (
  db: BallgameDb,
  seasonGameId: string,
  managedTeam: 0 | 1 | null,
): Promise<ExhibitionGameSetup> => {
  const records = await loadRecords(db, seasonGameId);
  if (!records) throw new Error(`League game not found: ${seasonGameId}`);
  const { game, home, away } = records;
  return buildSeasonGameSetup(db, game, home, away, managedTeam);
};
