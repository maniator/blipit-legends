/**
 * Moves the unfinished games of a previous version, and its other saves, to the new one. Every game
 * is written in its new form before the old one is deleted, so one that can't be moved, or that
 * the app closes on, is still there as it was.
 */
import { SAVE_FORMAT } from "@blipit/engine";
import { resolveRestoreLabels } from "@feat/customTeams/adapters/customTeamAdapter";
import {
  findCarriedFrom,
  removeEngineGame,
  removeHalves,
} from "@feat/engineGames/storage/engineSaves";
import type { EngineGameApp, EngineGameRecord } from "@feat/engineGames/storage/types";
import type { State } from "@feat/gameplay/context/gameStateTypes";
import {
  isSeasonGameOpen,
  keptSeasonGameIds,
  noteEngineGame,
  readSeasonGameProgress,
  type SeasonGameProgress,
} from "@feat/leagues/storage/seasonGameProgress";
import { leagueCopyId, leagueGameIdOfSave } from "@feat/leagues/utils/leagueSave";
import {
  keepLeftGame,
  type LeftGame,
  readLeftGame,
  type ResumableGame,
} from "@feat/saves/storage/leftGame";
import { SaveStore } from "@feat/saves/storage/saveStore";
import { SaveIsGone, tellSavesMoved } from "@feat/saves/utils/savesMoved";
import { appLog } from "@shared/utils/logger";

import { type BallgameDb, getDb } from "@storage/db";
import { generateGameInstanceId } from "@storage/generateId";
import { findStoredDocs, readStoredDocs, writeStoredDoc } from "@storage/storedDocs";
import type { SaveRecord, SeasonGameRecord, TeamRecord } from "@storage/types";

import { type CarriedGame, carryOver } from "./carryOver";

/** A tab that the browser has put to sleep can hold the lock for as long as it sleeps. */
const MAX_WAIT_MS = 5000;

/** Runs the task also without the lock. Then the database decides which of two tabs is first. */
const withLock = async <T>(task: () => Promise<T>): Promise<T> => {
  const locks = globalThis.navigator?.locks;
  if (!locks) return task();
  let hasLock = false;
  try {
    return await locks.request(
      "ballgame-move-games",
      { signal: AbortSignal.timeout(MAX_WAIT_MS) },
      () => {
        hasLock = true;
        return task();
      },
    );
  } catch (err) {
    if (hasLock) throw err;
    appLog.warn("[carryOver] goes on without the lock:", err);
    return task();
  }
};

/**
 * One at a time, in all tabs: the game page and the pass over all saves may want the same one.
 * Browsers without the Web Locks API only wait within a tab.
 */
let last: Promise<unknown> = Promise.resolve();
const inTurn = <T>(task: () => Promise<T>): Promise<T> => {
  const run = () => withLock(task);
  const result = last.then(run, run);
  last = result;
  return result;
};

const toNumber = (seed: string): number => (parseInt(seed, 36) || 0) >>> 0;

const withLabels = async (db: BallgameDb, state: State): Promise<State> => {
  const teams = (await db.teams.findByIds(state.teams ?? []).exec()).values();
  const known = [...teams].map((team) => team.toJSON() as unknown as TeamRecord);
  return { ...state, teamLabels: resolveRestoreLabels(state, known as never) };
};

interface NewRecord extends Pick<EngineGameRecord, "id" | "seasonGameId" | "updated"> {
  carried: CarriedGame;
  app: Omit<EngineGameApp, "view">;
}

/**
 * @param isReplaced Asked when there is a game with this id already.
 * @returns False when that one stays.
 */
const store = (
  db: BallgameDb,
  { id, seasonGameId, updated, carried, app }: NewRecord,
  isReplaced: (stored: EngineGameRecord) => boolean = () => false,
) => {
  const { game, view } = carried;
  return writeStoredDoc<EngineGameRecord>(db.engineGames, id, (stored) =>
    stored && !isReplaced(stored)
      ? null
      : {
          id,
          seasonGameId,
          // The result of a game that is over was counted when it ended.
          status: view.gameOver ? "settled" : "live",
          updated,
          format: SAVE_FORMAT,
          body: { game, app: { ...app, view } },
        },
  );
};

const asResumable = ({ id, body }: EngineGameRecord): ResumableGame | null => {
  const { view, setup, seed, name } = body.app;
  if (!view || !setup || seed === undefined) return null;
  const stateSnapshot = { state: view, rngState: null };
  return { id, seed, setup, name, stateSnapshot, onNewEngine: true };
};

const read = async (db: BallgameDb, id: string) =>
  (await readStoredDocs<EngineGameRecord>(db.engineGames, [id]))[0];

/** What this tab was playing may be further than its save. */
const furthest = (save: SaveRecord, left: LeftGame | null): SaveRecord =>
  left?.id === save.id && !left.engineGame && left.progressIdx > save.progressIdx
    ? { ...save, setup: left.setup, stateSnapshot: left.stateSnapshot }
    : save;

/** Null for a game that is too old to move, and undefined for one that isn't there any more. */
type Moved = ResumableGame | null | undefined;

/** Whether the old save is gone, or why the new game can't take its place. */
const deleteOld = (save: SaveRecord) =>
  SaveStore.deleteMovedSave(save).catch((err: unknown) => {
    // The game is safe where it is now. The next pass tries this again.
    appLog.error(`[carryOver] could not delete ${save.id}, which has moved:`, err);
    return "deleted" as const;
  });

/** An older version of the app can be saving the game while it moves. */
const MAX_ATTEMPTS = 3;

/** Whether a game has this id, or had it when its result was counted. */
const isTaken = async (db: BallgameDb, id: string, isOver: boolean): Promise<boolean> =>
  Boolean(await read(db, id)) ||
  // A game that is over adds nothing to that result.
  (!isOver && (await readStoredDocs(db.completedGames, [id])).length > 0);

const moveSave = async (db: BallgameDb, saveId: string, attempt = 1): Promise<Moved> => {
  const [stored] = await readStoredDocs<SaveRecord>(db.saves, [saveId]);
  const before = await findCarriedFrom(db, saveId);
  if (!stored) return before.length > 0 ? asResumable(before[0]) : undefined;

  const moved = before.find(({ body }) => body.app.carriedAt === stored.updatedAt);
  if (moved) {
    // The app closed before the old save was deleted. The game may have been played on since.
    await deleteOld(stored);
    return asResumable(moved);
  }

  const left = readLeftGame();
  const { seed, setup, stateSnapshot, name, createdAt, updatedAt } = furthest(stored, left);
  if (!stateSnapshot) return null;

  const leagueGame = leagueGameIdOfSave({ setup, stateSnapshot });
  // A game from before games had an id counts under the id of its save.
  const ownId = leagueGame
    ? leagueCopyId(saveId, leagueGame)
    : (stateSnapshot.state.gameInstanceId ?? saveId);
  // Two saves can be of one game. Each goes on by itself, and the first to end is counted.
  const isOver = stateSnapshot.state.gameOver === true;
  const id = (await isTaken(db, ownId, isOver)) ? generateGameInstanceId() : ownId;

  const labeled = await withLabels(db, stateSnapshot.state);
  const carried = carryOver(labeled, id, toNumber(seed));
  if (!carried) return null;
  if (id !== ownId) carried.view.countsAs = ownId;
  const app = {
    name: name.replace(/ · Inning \d+$/, ""),
    seed,
    createdAt,
    setup: { ...setup, seasonGameId: undefined },
    carriedFrom: saveId,
    carriedAt: updatedAt,
  };
  if (!(await store(db, { id, seasonGameId: "", updated: updatedAt, carried, app }))) {
    if (attempt < MAX_ATTEMPTS) return moveSave(db, saveId, attempt + 1);
    throw new Error(`There is a game ${id} already`);
  }
  const old = await deleteOld(stored);
  if (old === "gone" || (old === "changed" && attempt < MAX_ATTEMPTS)) {
    await removeEngineGame(db, id);
    // The player deleted it meanwhile or played on, or another tab moved it.
    return moveSave(db, saveId, attempt + 1);
  }
  if (left?.id === saveId) {
    const { game, view } = carried;
    keepLeftGame({
      ...left,
      id,
      stateSnapshot: { state: view, rngState: null },
      engineGame: { game, stored: true, name: app.name, createdAt },
    });
  }
  return asResumable((await read(db, id))!);
};

const moveLeagueGame = async (
  db: BallgameDb,
  { seed, setup, stateSnapshot, chosen }: SeasonGameProgress,
): Promise<Moved> => {
  const id = setup.seasonGameId;
  // A note can be older than the game: one from an older version of the app in another tab, or one
  // that was left when there was no room for a new one.
  const isOlder = ({ body }: EngineGameRecord): boolean =>
    (body.app.view?.pitchKey ?? 0) < (stateSnapshot.state.pitchKey ?? 0);
  // A game that is over has a result, which only waits to be counted.
  const isReplaced = (stored: EngineGameRecord) =>
    stored.status === "live" && (chosen === true || isOlder(stored));
  const goOnWith = (record: EngineGameRecord) => {
    noteEngineGame(record);
    return asResumable(record);
  };
  const existing = await read(db, id);
  if (existing && !isReplaced(existing)) return goOnWith(existing);

  const labeled = await withLabels(db, stateSnapshot.state);
  const carried = carryOver(labeled, id, toNumber(seed));
  if (!carried) return null;
  const [awayTeam, homeTeam] = carried.view.teamLabels;
  const now = Date.now();
  const app = { name: `${awayTeam} vs ${homeTeam}`, seed, createdAt: now, setup, carriedFrom: id };
  await store(db, { id, seasonGameId: id, updated: now, carried, app }, isReplaced);
  if (existing) await removeHalves(db, id);
  return goOnWith((await read(db, id))!);
};

/**
 * Moves one game, if that wasn't done before.
 *
 * @returns The game to open in its place, or null when it can't go on: it was saved before saves
 * said who plays. It stays as it is then.
 * @throws `SaveIsGone` when it isn't there any more, and another error when it can't be moved now.
 */
export const carryOverGame = (game: ResumableGame): Promise<ResumableGame | null> =>
  inTurn(async () => {
    const db = await getDb();
    const { seasonGameId } = game.setup;
    const { seed, setup, stateSnapshot } = game;
    if (!stateSnapshot) return null;
    const chosen = seasonGameId ? readSeasonGameProgress(seasonGameId)?.chosen : undefined;
    const moved = seasonGameId
      ? await moveLeagueGame(db, {
          ...{ seed, stateSnapshot, chosen },
          setup: { ...setup, seasonGameId },
        })
      : await moveSave(db, game.id);
    if (moved === undefined) throw new SaveIsGone(game.id);
    return moved;
  });

/** Moves every unfinished game of a previous version, including in-progress league games. The one open in this tab is moved when it is opened. */
export const carryOverAll = async (): Promise<void> => {
  const db = await getDb();
  const saves = await findStoredDocs<SaveRecord>(db.saves, {});
  const idle = saves.filter((save) => save.id !== readLeftGame()?.id);
  // Of two saves of one game, the one that is further keeps the game's id.
  const moves = idle
    .sort((a, b) => b.progressIdx - a.progressIdx)
    .map(({ id }) => ({ id, move: () => moveSave(db, id) }));
  for (const id of keptSeasonGameIds()) {
    moves.push({
      id,
      move: async () => {
        const kept = readSeasonGameProgress(id);
        if (!kept || kept.engineGame || !(await isSeasonGameOpen(id))) return undefined;
        return moveLeagueGame(db, kept);
      },
    });
  }
  // In-progress league games that are only in the database (no local note yet).
  const inProgress = await findStoredDocs<SeasonGameRecord>(db.seasonGames, {
    status: "in_progress",
  });
  for (const { id } of inProgress) {
    if (moves.some((m) => m.id === id)) continue;
    moves.push({
      id,
      move: async () => {
        const kept = readSeasonGameProgress(id);
        if (!kept || kept.engineGame) return undefined;
        return moveLeagueGame(db, kept);
      },
    });
  }
  let hasMoved = false;
  for (const { id, move } of moves) {
    try {
      const moved = await inTurn(move);
      if (moved) hasMoved = true;
      if (moved === null) appLog.warn(`[carryOver] ${id} is too old and stays as it is.`);
    } catch (err) {
      appLog.error(`[carryOver] could not move ${id}, which stays as it is:`, err);
    }
  }
  if (hasMoved) tellSavesMoved();
};
