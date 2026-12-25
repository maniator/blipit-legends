/**
 * Games on the new engine: one record per game, and one per finished half inning with its events.
 *
 * A game is one record so that a save is complete or didn't happen; the browser can't write to two
 * collections as one step. The events of a half inning are written first. If the app closes in
 * between, the half inning is played on from the last save and its events are written again.
 */
import {
  type ClosedHalf,
  openBook,
  openSaved,
  type Running,
  SAVE_FORMAT,
  type SavedGame,
  saveGame,
  writeBook,
} from "@blipit/engine";
import { appLog } from "@shared/utils/logger";
import { deepEqual } from "rxdb";

import { type BallgameDb, getDb } from "@storage/db";
import {
  findStoredDocs,
  readStoredDocs,
  removeStoredDoc,
  writeStoredDoc,
} from "@storage/storedDocs";

import { removeEngineGame } from "./engineSaves";
import type { EngineEventsRecord, EngineGameBody, EngineGameRecord } from "./types";

export type OpenedEngineGame =
  | { ok: true; running: Running; seasonGameId: string | null; app: EngineGameBody["app"] }
  | { ok: false; why: "missing" | "newer" | "finished" | "damaged" };

/**
 * Why a game was not stored: it was deleted, it is over, or what is stored is newer, by this game's
 * own count or because a newer version of the app wrote it.
 */
export type NotKept = "missing" | "over" | "newer";

export type KeepResult =
  /** `unstored` are the half innings that could not be stored. Hand them in again. */
  { stored: true; unstored: ClosedHalf[] } | { stored: false; why: NotKept };

export interface NewEngineGame {
  running: Running;
  seasonGameId?: string | null;
  app?: EngineGameBody["app"];
}

const halfId = (gameId: string, inning: number, batting: number): string =>
  `${gameId}:${inning}:${batting}`;

/** Why `game` may not replace what is stored, or null when it may. */
const reasonNotTo = (stored: EngineGameRecord | undefined, game: SavedGame): NotKept | null => {
  if (!stored) return "missing";
  if (stored.format > SAVE_FORMAT) return "newer";
  const { next } = stored.body.game.book;
  if (stored.status === "live") return next > game.book.next ? "newer" : null;
  // The end may be handed in again, for half innings that could not be stored with it.
  return stored.status === "final" && next === game.book.next ? null : "over";
};

const withGame = (
  record: EngineGameRecord,
  game: SavedGame,
  app: EngineGameBody["app"] = {},
): EngineGameRecord => ({
  ...record,
  status: game.snapshot ? "live" : "final",
  updated: Date.now(),
  format: game.format,
  body: { ...record.body, game, app: { ...record.body.app, ...app } },
});

export const makeEngineGameStore = (getDbFn: () => Promise<BallgameDb>) => {
  const read = async (id: string): Promise<EngineGameRecord | undefined> =>
    (await readStoredDocs((await getDbFn()).engineGames, [id]))[0];

  const findHalves = async (gameId: string): Promise<EngineEventsRecord[]> =>
    findStoredDocs((await getDbFn()).engineEvents, { gameId });

  /**
   * The half innings of a game that ended before the point where it was saved, in the order they
   * were played. Later ones can be on the disk too, when the app closed before the game itself was
   * stored. They are played again, and may go differently.
   */
  const readHalves = async (gameId: string): Promise<EngineEventsRecord[]> => {
    const { book, current } = (await read(gameId))?.body.game ?? {};
    const savedUpTo = current?.[0]?.n ?? book?.next ?? 0;
    return (await findHalves(gameId))
      .filter(({ events }) => events[0]!.n < savedUpTo)
      .sort((a, b) => a.inning - b.inning || a.batting - b.batting);
  };

  const removeHalves = async (gameId: string): Promise<void> => {
    const { engineEvents } = await getDbFn();
    for (const { id } of await findHalves(gameId)) {
      await removeStoredDoc(engineEvents, id, { events: [] });
    }
  };

  /**
   * Stores a game that is about to begin.
   * @returns False when there is a game with this id already. That one goes on; open it instead.
   */
  const create = async ({
    running,
    seasonGameId = null,
    app = {},
  }: NewEngineGame): Promise<boolean> => {
    const { gameId: id } = running.game.setup;
    const { engineGames } = await getDbFn();
    const game = saveGame(running);
    return writeStoredDoc<EngineGameRecord>(engineGames, id, (stored) =>
      stored
        ? null
        : withGame(
            {
              id,
              seasonGameId: seasonGameId ?? "",
              status: "live",
              updated: 0,
              format: game.format,
              body: { game, app },
            },
            game,
          ),
    );
  };

  /**
   * Stores where a game stands now, with the half innings that ended since the last time and
   * what changed in `app`.
   */
  const keep = async (running: Running, app?: EngineGameBody["app"]): Promise<KeepResult> => {
    const { gameId } = running.game.setup;
    const { engineGames, engineEvents } = await getDbFn();
    const game = saveGame(running);
    const refused = reasonNotTo(await read(gameId), game);
    if (refused) return { stored: false, why: refused };

    const unstored: ClosedHalf[] = [];
    for (const half of running.closed) {
      const { inning, batting, events } = half;
      const id = halfId(gameId, inning, batting);
      try {
        await writeStoredDoc(engineEvents, id, () => ({ id, gameId, inning, batting, events }));
      } catch (err) {
        // A page of history can go missing, but never the game.
        appLog.warn(`[engineGameStore] could not store the events of ${id}:`, err);
        unstored.push(half);
      }
    }

    let why: NotKept | null = null;
    await writeStoredDoc<EngineGameRecord>(engineGames, gameId, (now) => {
      why = reasonNotTo(now, game);
      return now && !why ? withGame(now, game, app) : null;
    });
    if (!why) return { stored: true, unstored };
    // It was deleted meanwhile, so nothing else would ever delete these.
    if (why === "missing") await removeHalves(gameId);
    return { stored: false, why };
  };

  /** Opens a stored game to play on. Never changes it, also when it can't be opened. */
  const open = async (id: string): Promise<OpenedEngineGame> => {
    const record = await read(id);
    if (!record) return { ok: false, why: "missing" };
    const opened = openSaved(record.body.game);
    if (!opened.ok) return opened;
    return {
      ok: true,
      running: opened.running,
      seasonGameId: record.seasonGameId || null,
      app: record.body.app,
    };
  };

  /** Whether the events tell the same game as its box score. */
  const matchesItsEvents = async (record: EngineGameRecord): Promise<boolean> => {
    const { setup, book, current } = record.body.game;
    const halves = await readHalves(record.id);
    try {
      const events = [...halves.flatMap((half) => half.events), ...current];
      return deepEqual(writeBook(openBook(setup), events), book);
    } catch {
      // Some are missing.
      return false;
    }
  };

  /**
   * Marks a final game as settled, once everything that follows from it is stored. The events are
   * then deleted, because the box score says the same in a tenth of the space. They stay when it
   * doesn't. Safe to call again, which finishes what was cut short.
   *
   * Stop the game's saver first: it may still hold half innings that could not be stored.
   */
  const settle = async (id: string): Promise<void> => {
    const { engineGames } = await getDbFn();
    const record = await read(id);
    if (!record || record.status === "live" || record.format > SAVE_FORMAT) return;
    if (record.status === "final") {
      // One that was begun on the old engine has no events from before.
      const matches = !!record.body.app.carriedFrom || (await matchesItsEvents(record));
      if (!matches) {
        appLog.warn(`[engineGameStore] the events of ${id} don't match its box score; kept.`);
      }
      await writeStoredDoc<EngineGameRecord>(engineGames, id, (now) => {
        if (now?.status !== "final") return null;
        const body = matches ? now.body : { ...now.body, eventsKept: true as const };
        return { ...now, body, status: "settled", updated: Date.now() };
      });
    }
    const settled = await read(id);
    if (settled?.status === "settled" && !settled.body.eventsKept) await removeHalves(id);
  };

  /** Deletes a game and its events, also when this version of the app can't open it. */
  const remove = async (id: string): Promise<void> => removeEngineGame(await getDbFn(), id);

  return { create, keep, open, read, readHalves, settle, remove };
};

export type EngineGameStoreApi = ReturnType<typeof makeEngineGameStore>;

export const EngineGameStore = makeEngineGameStore(getDb);
