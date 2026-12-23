import type { SeasonGameRecord, SeasonRecord } from "@feat/league/storage/types";

import type { BallgameDb } from "@storage/db";

import { seasonProgressOf } from "./seasonProgress";

export interface LeagueInPlay {
  id: string;
  name: string;
  /** Such as "Day 3 / 14" or "The final". */
  progress: string;
}

export interface HomeLeagues {
  /** Leagues with a season being played, the one played last first. */
  inPlay: readonly LeagueInPlay[];
  /** Whether a season was finished or abandoned, so that there is something to look back at. */
  hasPastSeasons: boolean;
}

/** When the season's last game was played, or when it began if none was. */
const lastPlayedAt = async (db: BallgameDb, season: SeasonRecord): Promise<number> => {
  // Its last result is from the day being played or the one before: no need to read them all.
  const docs = await db.seasonGames
    .find({
      selector: {
        seasonId: season.id,
        status: "completed",
        gameDay: { $gte: season.currentGameDay - 1 },
      },
    })
    .exec();
  const ends = docs.map((doc) => (doc.toJSON() as unknown as SeasonGameRecord).completedAt ?? 0);
  return Math.max(season.createdAt, ...ends);
};

/** What the home page says about the player's leagues. */
export const loadHomeLeagues = async (db: BallgameDb): Promise<HomeLeagues> => {
  const docs = await db.seasons.find().exec();
  const seasons = docs.map((doc) => doc.toJSON() as unknown as SeasonRecord);
  const active = seasons.filter(({ status }) => status === "active");
  const played = await Promise.all(
    active.map(async (season) => ({ season, at: await lastPlayedAt(db, season) })),
  );
  return {
    inPlay: played
      .sort((a, b) => b.at - a.at)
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
