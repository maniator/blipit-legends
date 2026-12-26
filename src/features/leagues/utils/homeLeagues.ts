import type { SeasonGameRecord, SeasonRecord, SeasonTeamRecord } from "@feat/league/storage/types";
import {
  keptSeasonGameTimes,
  lastSeasonGameId,
  readSeasonGameProgress,
} from "@feat/leagues/storage/seasonGameProgress";
import { readLeftGame } from "@feat/saves/storage/leftGame";

import type { BallgameDb } from "@storage/db";

import { isLeagueSave } from "./leagueSave";
import { seasonProgressOf } from "./seasonProgress";
import { seasonTeamName } from "./seasonTeam";

export interface LeagueInPlay {
  id: string;
  name: string;
  /** Such as "Day 3 / 14" or "The final". */
  progress: string;
}

export interface HomeLeagueGame {
  id: string;
  league: string;
  matchup: string;
  line?: string;
  current: boolean;
}

export interface HomeLeagues {
  /** Leagues with a season being played, the one played or started last first. */
  inPlay: readonly LeagueInPlay[];
  /** Whether a season was finished or abandoned, so that there is something to look back at. */
  hasPastSeasons: boolean;
  games?: HomeLeagueGame[];
  exhibition?: boolean;
}

/** Share the same query for sorting and indicating games left in progress. */
const seasonActivity = async (
  db: BallgameDb,
  { id: seasonId, currentGameDay }: SeasonRecord,
  keptTimes: ReadonlyMap<string, number>,
) => {
  // The last result is from the day being played or the one before: no need to read them all.
  const docs = await db.seasonGames
    .find({ selector: { seasonId, gameDay: { $gte: currentGameDay - 1 } } })
    .exec();
  const games = docs.map((doc) => doc.toJSON() as unknown as SeasonGameRecord);
  const open = games.filter(
    ({ id, status, gameDay }) =>
      status !== "completed" && gameDay <= currentGameDay && keptTimes.has(id),
  );
  const times = games
    .map(({ id, status, completedAt }) =>
      status === "completed" ? (completedAt ?? 0) : keptTimes.get(id),
    )
    .filter((time) => time !== undefined);
  return { playedAt: Math.max(0, ...times), open };
};

/** What the home page says about the player's leagues. */
export const loadHomeLeagues = async (db: BallgameDb): Promise<HomeLeagues> => {
  const docs = await db.seasons.find().exec();
  const seasons = docs.map((doc) => doc.toJSON() as unknown as SeasonRecord);
  const active = seasons.filter(({ status }) => status === "active");
  const keptTimes = await keptSeasonGameTimes(db);
  const found = await Promise.all(
    active.map(async (season) => ({ season, ...(await seasonActivity(db, season, keptTimes)) })),
  );
  const left = readLeftGame();
  const currentId = left ? null : lastSeasonGameId();
  const paused = found
    .flatMap(({ season, open }) => open.map((game) => ({ game, league: season.name })))
    .sort((a, b) => (keptTimes.get(b.game.id) ?? 0) - (keptTimes.get(a.game.id) ?? 0));
  // A single lookup, only when there are games to show. Use the locked season names.
  const teams = paused.length
    ? await db.seasonTeams
        .findByIds(paused.flatMap(({ game }) => [game.awaySeasonTeamId, game.homeSeasonTeamId]))
        .exec()
    : null;
  const name = (id: string) => {
    const team = teams?.get(id)?.toJSON() as SeasonTeamRecord | undefined;
    return team?.rosterSnapshot ? seasonTeamName(team) : undefined;
  };
  const games: HomeLeagueGame[] = [];
  for (const { game, league } of paused) {
    const away = name(game.awaySeasonTeamId);
    const home = name(game.homeSeasonTeamId);
    const state = readSeasonGameProgress(game.id)?.stateSnapshot.state;
    if (!away || !home || state?.gameOver) continue;
    games.push({
      id: game.id,
      league,
      current: game.id === currentId,
      matchup: `${away} at ${home}`,
      line:
        state?.score && state.inning
          ? `${state.score.join("–")} · Inning ${state.inning}`
          : undefined,
    });
  }
  const lastUsed = ({ season, playedAt }: (typeof found)[number]) =>
    Math.max(season.createdAt, playedAt);
  return {
    ...(games.length ? { games } : {}),
    ...(left && !isLeagueSave(left) ? { exhibition: true } : {}),
    inPlay: found
      .sort((a, b) => lastUsed(b) - lastUsed(a))
      .map(({ season }) => {
        const { day, totalDays, playoffs } = seasonProgressOf(season);
        return {
          id: season.id,
          name: season.name,
          progress: playoffs ?? `Day ${day} / ${totalDays}`,
        };
      }),
    hasPastSeasons: seasons.length > active.length,
  };
};
