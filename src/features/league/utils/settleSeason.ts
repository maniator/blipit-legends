import {
  deriveSeasonValues,
  drawPlayoffSeeds,
  hasPlayoffs,
  isSeasonOver,
  pickChampion,
  playoffGamesToAdd,
  restAfterDaysOff,
  seasonByPlayingTeam,
  seasonsOfSameLeague,
} from "@blipit/league";
import type {
  SeasonGameRecord,
  SeasonPlayerStateRecord,
  SeasonRecord,
  SeasonTeamRecord,
} from "@feat/league/storage/types";
import { completeSeasonIfFinished } from "@feat/league/utils/completeSeason";
import { patchAllStored, patchStored, readStored } from "@feat/league/utils/seasonLock";
import type { RxCollection, RxDocument } from "rxdb";

import type { BallgameDb } from "@storage/db";
import { generateGameSeed } from "@storage/generateId";

export type { PitcherRest } from "@blipit/league";

/** Patches only the documents that differ, because every write wakes the live pages. */
async function patchChanged<T extends object>(
  collection: RxCollection<T>,
  docs: ReadonlyMap<string, RxDocument<T>>,
  values: ({ id: string } & Partial<T>)[],
): Promise<void> {
  const changed = values.filter(({ id, ...patch }) => {
    const current = docs.get(id)?.toJSON() as T | undefined;
    return (
      current &&
      (Object.keys(patch) as (keyof T)[]).some((key) => current[key] !== (patch as T)[key])
    );
  });
  await patchAllStored<T>(collection, new Map(changed.map((value) => [value.id, value])));
}

/**
 * The season with a seed for every game its playoffs could need. They are drawn and stored when the
 * playoffs start, before any of the games, and never again.
 */
async function withPlayoffSeeds(
  db: BallgameDb,
  seasonDoc: RxDocument<SeasonRecord>,
  { games, teams }: { games: SeasonGameRecord[]; teams: SeasonTeamRecord[] },
): Promise<SeasonRecord> {
  // From the disk: another tab may have drawn them, and then those count.
  const read = async () => {
    const [stored] = await readStored<SeasonRecord>(db.seasons, { id: seasonDoc.id });
    return stored ?? (seasonDoc.toJSON() as SeasonRecord);
  };
  const season = await read();
  const playoffSeeds = drawPlayoffSeeds({ season, games, teams }, generateGameSeed);
  if (!playoffSeeds) return season;
  await patchStored(
    seasonDoc,
    ({ featureFlags }) => ({ featureFlags: { ...featureFlags, playoffSeeds } }),
    ({ featureFlags }) => !featureFlags?.playoffSeeds,
  );
  return read();
}

/**
 * Brings everything a season keeps besides its games up to date with the finished games:
 * team records, pitcher rest, the games of the final, the current day and the champion.
 *
 * Every write is a final value ("9 wins") and not a step ("one more win"). It can therefore run
 * again at any time, and it finishes the job when the app was closed right after a game ended.
 *
 * @returns Whether the season has no games left to play.
 */
export async function settleSeason(db: BallgameDb, seasonId: string): Promise<boolean> {
  // From the disk: another tab may have played games that this one doesn't know about.
  const [seasonDoc, storedGames, teamDocs] = await Promise.all([
    db.seasons.findOne(seasonId).exec(),
    readStored<SeasonGameRecord>(db.seasonGames, { seasonId }),
    db.seasonTeams.find({ selector: { seasonId } }).exec(),
  ]);
  if (!seasonDoc) return false;

  // ── The final, once the regular season is over ────────────────────────────
  const addedGames =
    seasonDoc.status === "active"
      ? playoffGamesToAdd({
          season: await withPlayoffSeeds(db, seasonDoc, { games: storedGames, teams: teamDocs }),
          games: storedGames,
          teams: teamDocs,
        })
      : [];
  if (addedGames.length > 0) await db.seasonGames.bulkInsert(addedGames);

  const games = [...storedGames, ...addedGames];

  const { standings, pitcherRest, daysOff, nextGameDay } = deriveSeasonValues(
    games,
    teamDocs.map((doc) => doc.id),
    seasonDoc.rulesetVersion,
  );

  // ── Team records ──────────────────────────────────────────────────────────
  await patchChanged<SeasonTeamRecord>(
    db.seasonTeams,
    new Map(teamDocs.map((doc) => [doc.id, doc])),
    standings.map(({ seasonTeamId: id, wins, losses, ties, runDifferential }) => ({
      id,
      wins,
      losses,
      ties,
      runDifferential,
    })),
  );

  // ── Pitcher rest: as the last game of each team left it, and the days off since ──
  const stateDocs = await db.seasonPlayerState.findByIds(pitcherRest.map(({ id }) => id)).exec();
  const teamById = new Map(teamDocs.map((doc) => [doc.id, doc]));
  await patchChanged<SeasonPlayerStateRecord>(
    db.seasonPlayerState,
    stateDocs,
    pitcherRest.map((rest) => {
      const { playerId, seasonTeamId = "" } = stateDocs.get(rest.id) ?? {};
      const team = teamById.get(seasonTeamId);
      if (!playerId || !team) return rest;
      return restAfterDaysOff(rest, daysOff[seasonTeamId], {
        playerId,
        rosterSnapshot: team.rosterSnapshot,
        rulesetVersion: seasonDoc.rulesetVersion,
      });
    }),
  );

  // ── Current day: the first one with a game left ───────────────────────────
  if (nextGameDay > seasonDoc.currentGameDay) {
    await patchStored(seasonDoc, { currentGameDay: nextGameDay });
  }

  // ── Champion, if that was the last game ───────────────────────────────────
  return completeSeasonIfFinished(db, seasonId, games);
}

/**
 * An older version of the app, still open in another tab, knows no final: it ends the season after
 * the regular games, or counts the final's games as regular ones. This puts that right.
 */
async function repairLastFinal(db: BallgameDb): Promise<void> {
  const seasons = await readStored<SeasonRecord>(db.seasons, {});
  // Leagues run side by side, so the last one to end needn't be the last one that began.
  const last = seasons
    .filter(({ status }) => status === "complete")
    .sort((a, b) => (b.completedAt ?? 0) - (a.completedAt ?? 0))
    .at(0);
  if (!last || !hasPlayoffs(last)) return;
  // It can't go on once its league has begun another season, or its teams play somewhere else.
  if (seasonsOfSameLeague(last, seasons).at(-1)?.id !== last.id) return;
  const playing = seasonByPlayingTeam(seasons);
  if (last.leagues.some(({ teamIds }) => teamIds.some((id) => playing.has(id)))) return;
  const doc = await db.seasons.findOne(last.id).exec();
  if (!doc) return;

  const games = await readStored<SeasonGameRecord>(db.seasonGames, { seasonId: last.id });
  // An import that was cut short can leave a season without its games.
  if (games.length === 0) return;
  const championTeamId = pickChampion(games, [], last);
  if (!isSeasonOver(games, last)) {
    await patchStored(doc, { status: "active", completedAt: null, championTeamId: null });
  } else if (last.championTeamId !== championTeamId) {
    await patchStored(doc, { championTeamId });
  }
}

/** Finishes what a closed app left undone in the seasons that are being played. */
export async function settleActiveSeasons(db: BallgameDb): Promise<void> {
  await repairLastFinal(db);
  const seasons = await db.seasons.find({ selector: { status: "active" } }).exec();
  for (const season of seasons) await settleSeason(db, season.id);
}
