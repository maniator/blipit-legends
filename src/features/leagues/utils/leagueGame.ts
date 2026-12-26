import {
  type PlayoffGame,
  playoffGameOf,
  type PlayoffSeries,
  playoffSeriesOf,
} from "@blipit/league";
import type { SeasonGameRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import { readStored } from "@feat/league/utils/seasonLock";

import type { BallgameDb } from "@storage/db";
import type { ExhibitionGameSetup, SeasonRecord } from "@storage/types";

import { buildSeasonGameSetup } from "./buildSeasonGameSetup";
import { loadSeasonTeamRoster } from "./loadSeasonTeamRoster";
import { playoffGameName } from "./playoffNames";
import { seasonTeamName } from "./seasonTeam";
import { seriesStanding } from "./seriesStanding";
import { seasonPitching, type StarterChoice, starterChoices } from "./starterChoices";

/** Where in the playoffs a game is. */
export interface PlayoffPlace extends PlayoffGame {
  /** Such as "The final, game 2". */
  name: string;
  bestOf: PlayoffSeries["bestOf"];
  /** How its series stands. */
  story: string;
}

interface Matchup {
  seasonId: string;
  /** Day as shown in the schedule, starting at 1. */
  day: number;
  awayName: string;
  homeName: string;
  /** Null for a game of the regular season. */
  playoff: PlayoffPlace | null;
}

/** What can be done with a league game right now. Only an open one may be played. */
export type LeagueGame =
  | { status: "unknown" }
  | (Matchup & { status: "finished"; awayScore: number; homeScore: number })
  | (Matchup & { status: "season_over" })
  | (Matchup & { status: "not_yet" })
  /** `playersSide` is the side of the team the player manages this season, if it plays here. */
  | (Matchup & { status: "open"; playersSide: 0 | 1 | null });

interface Records {
  game: SeasonGameRecord;
  season: SeasonRecord;
  away: SeasonTeamRecord;
  home: SeasonTeamRecord;
}

const loadRecords = async (db: BallgameDb, seasonGameId: string): Promise<Records | null> => {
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

/** The side of the team the player manages this season, if it plays in this game. */
const playersSideOf = ({ season, away, home }: Records): 0 | 1 | null => {
  const { userCustomTeamId } = season;
  if (userCustomTeamId == null) return null;
  if (home.customTeamId === userCustomTeamId) return 1;
  return away.customTeamId === userCustomTeamId ? 0 : null;
};

const playoffPlaceOf = async (
  db: BallgameDb,
  { game, season, away, home }: Records,
): Promise<PlayoffPlace | null> => {
  const playoffGame = playoffGameOf(game);
  if (!playoffGame) return null;
  const games = await readStored<SeasonGameRecord>(db.seasonGames, { seasonId: game.seasonId });
  const series = playoffSeriesOf(games, season).find(({ round }) => round === playoffGame.round);
  if (!series) return null;
  const story = seriesStanding(season, series, (id) =>
    seasonTeamName(id === home.id ? home : away),
  );
  return {
    ...playoffGame,
    name: playoffGameName(season, playoffGame),
    bestOf: series.bestOf,
    story,
  };
};

export const loadLeagueGame = async (db: BallgameDb, seasonGameId: string): Promise<LeagueGame> => {
  const records = await loadRecords(db, seasonGameId);
  if (!records) return { status: "unknown" };
  const { game, season, away, home } = records;
  const matchup = {
    seasonId: season.id,
    day: game.gameDay + 1,
    awayName: seasonTeamName(away),
    homeName: seasonTeamName(home),
    playoff: await playoffPlaceOf(db, records),
  };

  if (game.status === "completed") {
    const { awayScore = 0, homeScore = 0 } = (game.boxscore ?? {}) as Record<
      string,
      number | undefined
    >;
    return { ...matchup, status: "finished", awayScore, homeScore };
  }
  if (season.status !== "active") return { ...matchup, status: "season_over" };
  if (game.gameDay > season.currentGameDay) {
    return { ...matchup, status: "not_yet" };
  }
  return { ...matchup, status: "open", playersSide: playersSideOf(records) };
};

/** The starters the player can choose from for this game. Empty when their team isn't in it. */
export const loadStarterChoices = async (
  db: BallgameDb,
  seasonGameId: string,
): Promise<StarterChoice[]> => {
  const records = await loadRecords(db, seasonGameId);
  const side = records && playersSideOf(records);
  if (!records || side === null) return [];
  const seasonTeam = side === 1 ? records.home : records.away;
  const team = await loadSeasonTeamRoster(db, seasonTeam);
  if (!team) return [];
  const [starters, seasons] = await Promise.all([
    starterChoices(db, seasonTeam.id, team, records.season.rulesetVersion),
    seasonPitching(db, seasonTeam),
  ]);
  return starters.map((starter) => ({ ...starter, season: seasons.get(starter.id) ?? null }));
};

interface SetUpOptions {
  managedTeam: 0 | 1 | null;
  /** Who starts for the player's team. Without one, it is the pitcher whose turn it is. */
  starterId?: string | null;
}

/** Everything `Game` needs to start this league game. */
export const setUpLeagueGame = async (
  db: BallgameDb,
  seasonGameId: string,
  { managedTeam, starterId = null }: SetUpOptions,
): Promise<ExhibitionGameSetup> => {
  const records = await loadRecords(db, seasonGameId);
  if (!records) throw new Error(`League game not found: ${seasonGameId}`);
  const { game, home, away } = records;
  const side = playersSideOf(records);
  const chosenStarters: [string | null, string | null] = [null, null];
  if (side !== null) chosenStarters[side] = starterId;
  return buildSeasonGameSetup(db, game, home, away, managedTeam, chosenStarters);
};
