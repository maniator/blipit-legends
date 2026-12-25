import type { SeasonGameRecord, SeasonRecord } from "@feat/league/storage/types";
import { keptSeasonGameTimes } from "@feat/leagues/storage/seasonGameProgress";

import type { BallgameDb } from "@storage/db";

import { seasonProgressOf } from "./seasonProgress";

export interface LeagueInPlay {
  id: string;
  name: string;
  /** Such as "Day 3 / 14" or "The final". */
  progress: string;
}

export interface HomeLeagues {
  /** Leagues with a season being played, the one played or started last first. */
  inPlay: readonly LeagueInPlay[];
  /** Whether a season was finished or abandoned, so that there is something to look back at. */
  hasPastSeasons: boolean;
}

/** When a game of the season was last played, to its end or not, or 0 if none was. */
const lastPlayedAt = async (
  db: BallgameDb,
  { id: seasonId, currentGameDay }: SeasonRecord,
  keptTimes: ReadonlyMap<string, number>,
): Promise<number> => {
  // The last result is from the day being played or the one before: no need to read them all.
  const docs = await db.seasonGames
    .find({ selector: { seasonId, gameDay: { $gte: currentGameDay - 1 } } })
    .exec();
  const times = docs
    .map((doc) => doc.toJSON() as unknown as SeasonGameRecord)
    .map(({ id, status, completedAt }) =>
      status === "completed" ? (completedAt ?? 0) : keptTimes.get(id),
    )
    .filter((time) => time !== undefined);
  return Math.max(0, ...times);
};

/** What the home page says about the player's leagues. */
export const loadHomeLeagues = async (db: BallgameDb): Promise<HomeLeagues> => {
  const docs = await db.seasons.find().exec();
  const seasons = docs.map((doc) => doc.toJSON() as unknown as SeasonRecord);
  const active = seasons.filter(({ status }) => status === "active");
  const keptTimes = await keptSeasonGameTimes(db);
  const found = await Promise.all(
    active.map(async (season) => ({ season, playedAt: await lastPlayedAt(db, season, keptTimes) })),
  );
  const lastUsed = ({ season, playedAt }: (typeof found)[number]) =>
    Math.max(season.createdAt, playedAt);
  return {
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
