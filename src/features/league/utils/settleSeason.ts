import type {
  SeasonGameRecord,
  SeasonPlayerStateRecord,
  SeasonTeamRecord,
} from "@feat/league/storage/types";
import { completeSeasonIfFinished } from "@feat/league/utils/completeSeason";
import { deriveStandings } from "@feat/league/utils/deriveStandings";
import { readStored } from "@feat/league/utils/seasonLock";

import type { BallgameDb } from "@storage/db";

/** How rested one pitcher is once a game is over. */
export type PitcherRest = Pick<
  SeasonPlayerStateRecord,
  "id" | "pitcherDaysRest" | "pitcherAvailability" | "pitcherStartsThisSeason"
>;

/** What `applySeasonGameResult` adds to a boxscore so that the season can catch up from it. */
interface SettledBoxscore {
  /** Keyed by seasonTeamId. */
  pitcherRest?: Record<string, PitcherRest[]>;
}

/** Patches a document only when something differs, because every write wakes the live pages. */
async function patchIfChanged<T extends object>(
  doc: { toJSON(): unknown; incrementalPatch(patch: Partial<T>): Promise<unknown> } | null,
  patch: Partial<T>,
): Promise<void> {
  if (!doc) return;
  const current = doc.toJSON() as T;
  const changed = (Object.keys(patch) as (keyof T)[]).some((key) => current[key] !== patch[key]);
  if (changed) await doc.incrementalPatch(patch);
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

  const games = storedGames.sort((a, b) => a.gameDay - b.gameDay);
  const completed = games.filter((game) => game.status === "completed");

  // ── Team records ──────────────────────────────────────────────────────────
  const standings = deriveStandings(
    completed,
    teamDocs.map((doc) => doc.id),
  );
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
  const rest: PitcherRest[] = teamDocs.flatMap(({ id }) => {
    const lastGame = completed.findLast(
      (game) => game.homeSeasonTeamId === id || game.awaySeasonTeamId === id,
    );
    return (lastGame?.boxscore as SettledBoxscore | null | undefined)?.pitcherRest?.[id] ?? [];
  });
  const stateDocs = await db.seasonPlayerState.findByIds(rest.map(({ id }) => id)).exec();
  for (const { id, ...values } of rest) {
    await patchIfChanged<SeasonPlayerStateRecord>(stateDocs.get(id) ?? null, values);
  }

  // ── Current day: the first one with a game left ───────────────────────────
  const nextDay =
    games.find((game) => game.status !== "completed")?.gameDay ?? (games.at(-1)?.gameDay ?? -1) + 1;
  if (nextDay > seasonDoc.currentGameDay) {
    await seasonDoc.incrementalPatch({ currentGameDay: nextDay });
  }

  // ── Champion, if that was the last game ───────────────────────────────────
  await completeSeasonIfFinished(db, seasonId);
}

/** Finishes what a closed app left undone in the seasons that are being played. */
export async function settleActiveSeasons(db: BallgameDb): Promise<void> {
  const seasons = await db.seasons.find({ selector: { status: "active" } }).exec();
  for (const season of seasons) await settleSeason(db, season.id);
}
