/**
 * Games on the new engine: one record per game, and one per finished half inning with its events.
 *
 * A game is one record so that a save is complete or didn't happen; the browser can't write to two
 * collections as one step. The events of a half inning are written first. If the app closes in
 * between, the half inning is played on from the last save and its events are written again.
 */
import {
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
import { readStoredDocs, removeStoredDoc, writeStoredDoc } from "@storage/storedDocs";

import type { EngineEventsRecord, EngineGameBody, EngineGameRecord } from "./types";

export type OpenedEngineGame =
  | { ok: true; running: Running; seasonGameId: string | null; app: EngineGameBody["app"] }
  | { ok: false; why: "missing" | "newer" | "finished" | "damaged" };

export interface NewEngineGame {
  running: Running;
  seasonGameId?: string | null;
  app?: EngineGameBody["app"];
}

const halfId = (gameId: string, inning: number, batting: number): string =>
  `${gameId}:${inning}:${batting}`;

/** The ids of every half inning that the game can have events of, in the order they are played. */
const halfIds = ({ id, body }: EngineGameRecord): string[] => {
  const innings = Math.max(body.game.book.innings, body.game.book.now.inning);
  return Array.from({ length: innings * 2 }, (_, i) => halfId(id, Math.floor(i / 2) + 1, i % 2));
};

/** Whether this version of the app may write to the game. A newer one's games are left alone. */
const isOpenHere = ({ status, format }: EngineGameRecord): boolean =>
  status === "live" && format <= SAVE_FORMAT;

const withGame = (record: EngineGameRecord, game: SavedGame): EngineGameRecord => ({
  ...record,
  status: game.snapshot ? "live" : "final",
  updated: Date.now(),
  format: game.format,
  body: { ...record.body, game },
});

export const makeEngineGameStore = (getDbFn: () => Promise<BallgameDb>) => {
  const read = async (id: string): Promise<EngineGameRecord | undefined> =>
    (await readStoredDocs((await getDbFn()).engineGames, [id]))[0];

  const readHalves = async (record: EngineGameRecord): Promise<EngineEventsRecord[]> => {
    const ids = halfIds(record);
    const halves = await readStoredDocs((await getDbFn()).engineEvents, ids);
    return halves.sort((a, b) => ids.indexOf(a.id) - ids.indexOf(b.id));
  };

  const removeHalves = async (record: EngineGameRecord): Promise<void> => {
    const { engineEvents } = await getDbFn();
    for (const id of halfIds(record)) await removeStoredDoc(engineEvents, id);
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
   * Stores where a game stands now, with the half innings that ended since the last time.
   * @returns False when there is nothing to update: the game was deleted or is already over, or
   * what is stored is newer.
   */
  const keep = async (running: Running): Promise<boolean> => {
    const { gameId } = running.game.setup;
    const { engineGames, engineEvents } = await getDbFn();
    const stored = await read(gameId);
    if (!stored || !isOpenHere(stored)) return false;

    const game = saveGame(running);
    for (const { inning, batting, events } of running.closed) {
      const id = halfId(gameId, inning, batting);
      try {
        await writeStoredDoc(engineEvents, id, () => ({ id, gameId, inning, batting, events }));
      } catch (err) {
        // A page of history can go missing, but never the game.
        appLog.warn(`[engineGameStore] could not store the events of ${id}:`, err);
      }
    }
    return writeStoredDoc<EngineGameRecord>(engineGames, gameId, (now) =>
      now && isOpenHere(now) && now.body.game.book.next <= game.book.next
        ? withGame(now, game)
        : null,
    );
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
    const halves = await readHalves(record);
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
   * doesn't.
   */
  const settle = async (id: string): Promise<void> => {
    const record = await read(id);
    if (record?.status !== "final") return;
    const matches = await matchesItsEvents(record);
    await writeStoredDoc<EngineGameRecord>((await getDbFn()).engineGames, id, (now) =>
      now ? { ...now, status: "settled", updated: Date.now() } : null,
    );
    if (matches) await removeHalves(record);
    else appLog.warn(`[engineGameStore] the events of ${id} don't match its box score; kept.`);
  };

  /** Deletes a game and its events. */
  const remove = async (id: string): Promise<void> => {
    const record = await read(id);
    if (!record) return;
    // The game goes last: it says which events there are.
    await removeHalves(record);
    await removeStoredDoc((await getDbFn()).engineGames, id);
  };

  return { create, keep, open, read, readHalves, settle, remove };
};

export type EngineGameStoreApi = ReturnType<typeof makeEngineGameStore>;

export const EngineGameStore = makeEngineGameStore(getDb);
