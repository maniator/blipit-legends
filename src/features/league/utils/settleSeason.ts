import { deriveSeasonValues } from "@blipit/league";
import type {
  SeasonGameRecord,
  SeasonPlayerStateRecord,
  SeasonTeamRecord,
} from "@feat/league/storage/types";
import { completeSeasonIfFinished } from "@feat/league/utils/completeSeason";
import { patchAllStored, patchStored, readStored } from "@feat/league/utils/seasonLock";
import type { RxCollection, RxDocument } from "rxdb";

import type { BallgameDb } from "@storage/db";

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
 * Brings everything a season keeps besides its games up to date with the finished games:
 * team records, pitcher rest, the current day and the champion.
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

  const { standings, pitcherRest, nextGameDay } = deriveSeasonValues(
    storedGames,
    teamDocs.map((doc) => doc.id),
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

  // ── Pitcher rest, as the last game of each team left it ───────────────────
  const stateDocs = await db.seasonPlayerState.findByIds(pitcherRest.map(({ id }) => id)).exec();
  await patchChanged<SeasonPlayerStateRecord>(db.seasonPlayerState, stateDocs, pitcherRest);

  // ── Current day: the first one with a game left ───────────────────────────
  if (nextGameDay > seasonDoc.currentGameDay) {
    await patchStored(seasonDoc, { currentGameDay: nextGameDay });
  }

  // ── Champion, if that was the last game ───────────────────────────────────
  return completeSeasonIfFinished(db, seasonId, storedGames);
}

/** Finishes what a closed app left undone in the seasons that are being played. */
export async function settleActiveSeasons(db: BallgameDb): Promise<void> {
  const seasons = await db.seasons.find({ selector: { status: "active" } }).exec();
  for (const season of seasons) await settleSeason(db, season.id);
}
