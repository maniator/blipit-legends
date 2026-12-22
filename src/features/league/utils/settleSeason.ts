import { deriveSeasonValues } from "@blipit/league";
import type {
  SeasonGameRecord,
  SeasonPlayerStateRecord,
  SeasonTeamRecord,
} from "@feat/league/storage/types";
import { completeSeasonIfFinished } from "@feat/league/utils/completeSeason";
import { patchStored, readStored } from "@feat/league/utils/seasonLock";
import type { RxDocument } from "rxdb";

import type { BallgameDb } from "@storage/db";

export type { PitcherRest } from "@blipit/league";

/** Patches a document only when something differs, because every write wakes the live pages. */
async function patchIfChanged<T extends object>(
  doc: RxDocument<T> | null,
  patch: Partial<T>,
): Promise<void> {
  if (!doc) return;
  const current = doc.toJSON() as T;
  const changed = (Object.keys(patch) as (keyof T)[]).some((key) => current[key] !== patch[key]);
  if (changed) await patchStored(doc, patch);
}

/**
 * Brings everything a season keeps besides its games up to date with the finished games:
 * team records, pitcher rest, the current day and the champion.
 *
 * Every write is a final value ("9 wins") and not a step ("one more win"). It can therefore run
 * again at any time, and it finishes the job when the app was closed right after a game ended.
 */
export async function settleSeason(db: BallgameDb, seasonId: string): Promise<void> {
  // From the disk: another tab may have played games that this one doesn't know about.
  const [seasonDoc, storedGames, teamDocs] = await Promise.all([
    db.seasons.findOne(seasonId).exec(),
    readStored<SeasonGameRecord>(db.seasonGames, { seasonId }),
    db.seasonTeams.find({ selector: { seasonId } }).exec(),
  ]);
  if (!seasonDoc) return;

  const { standings, pitcherRest, nextGameDay } = deriveSeasonValues(
    storedGames,
    teamDocs.map((doc) => doc.id),
    seasonDoc.rulesetVersion,
  );

  // ── Team records ──────────────────────────────────────────────────────────
  const teamDocById = new Map(teamDocs.map((doc) => [doc.id, doc]));
  for (const { seasonTeamId, wins, losses, ties, runDifferential } of standings) {
    await patchIfChanged<SeasonTeamRecord>(teamDocById.get(seasonTeamId) ?? null, {
      wins,
      losses,
      ties,
      runDifferential,
    });
  }

  // ── Pitcher rest, as the last game of each team left it ───────────────────
  const stateDocs = await db.seasonPlayerState.findByIds(pitcherRest.map(({ id }) => id)).exec();
  for (const { id, ...values } of pitcherRest) {
    await patchIfChanged<SeasonPlayerStateRecord>(stateDocs.get(id) ?? null, values);
  }

  // ── Current day: the first one with a game left ───────────────────────────
  if (nextGameDay > seasonDoc.currentGameDay) {
    await patchStored(seasonDoc, { currentGameDay: nextGameDay });
  }

  // ── Champion, if that was the last game ───────────────────────────────────
  await completeSeasonIfFinished(db, seasonId);
}

/** Finishes what a closed app left undone in the seasons that are being played. */
export async function settleActiveSeasons(db: BallgameDb): Promise<void> {
  const seasons = await db.seasons.find({ selector: { status: "active" } }).exec();
  for (const season of seasons) await settleSeason(db, season.id);
}
