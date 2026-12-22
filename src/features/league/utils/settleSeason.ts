import {
  deriveSeasonValues,
  FINAL_FORMAT,
  gamesToAddToFinal,
  isSeasonOver,
  pickChampion,
} from "@blipit/league";
import type {
  SeasonGameRecord,
  SeasonPlayerStateRecord,
  SeasonRecord,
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
 * team records, pitcher rest, the games of the final, the current day and the champion.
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

  // ── The final, once the regular season is over ────────────────────────────
  const addedGames =
    seasonDoc.status === "active"
      ? gamesToAddToFinal({ season: seasonDoc, games: storedGames, teams: teamDocs })
      : [];
  if (addedGames.length > 0) await db.seasonGames.bulkInsert(addedGames);

  const { standings, pitcherRest, nextGameDay } = deriveSeasonValues(
    [...storedGames, ...addedGames],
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

/**
 * An older version of the app, still open in another tab, knows no final: it ends the season after
 * the regular games, or counts the final's games as regular ones. This puts that right.
 */
async function repairLastFinal(db: BallgameDb): Promise<void> {
  const seasons = await readStored<SeasonRecord>(db.seasons, {});
  const last = seasons.sort((a, b) => b.createdAt - a.createdAt).at(0);
  if (last?.status !== "complete" || last.playoffFormat !== FINAL_FORMAT) return;
  // Only one season is played at a time.
  if (seasons.some(({ status }) => status === "active")) return;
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
