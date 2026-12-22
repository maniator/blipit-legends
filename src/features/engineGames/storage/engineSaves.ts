/**
 * Games on the new engine as the lists of saved games show them, next to those of today's engine.
 *
 * Part of the app's first download, so nothing here may load the engine.
 */
import type { BallgameDb } from "@storage/db";
import { fnv1a } from "@storage/hash";
import {
  findStoredDocs,
  readStoredDocs,
  removeStoredDoc,
  writeStoredDoc,
} from "@storage/storedDocs";
import type { SaveRecord } from "@storage/types";

import type { EngineEventsRecord, EngineGameRecord } from "./types";

/** A saved game, or null for a league game: those belong to their season. */
export const engineGameAsSave = (record: EngineGameRecord): SaveRecord | null => {
  const { name, seed, createdAt, setup, view } = record.body.app ?? {};
  if (record.seasonGameId !== "" || !setup || !view || seed === undefined) return null;
  return {
    id: record.id,
    name: `${name ?? ""} · ${view.gameOver ? "Final" : `Inning ${view.inning}`}`,
    seed,
    homeTeamId: setup.homeTeam,
    awayTeamId: setup.awayTeam,
    createdAt: createdAt ?? record.updated,
    updatedAt: record.updated,
    progressIdx: view.pitchKey,
    setup,
    scoreSnapshot: { away: view.score[0], home: view.score[1] },
    inningSnapshot: { inning: view.inning, atBat: view.atBat },
    stateSnapshot: { state: view, rngState: null },
    schemaVersion: 1,
    onNewEngine: true,
  };
};

const isSave = (save: SaveRecord | null): save is SaveRecord => save !== null;

export const engineGamesAsSaves = (records: EngineGameRecord[]): SaveRecord[] =>
  records.map(engineGameAsSave).filter(isSave);

export const listEngineSaves = async (db: BallgameDb): Promise<SaveRecord[]> =>
  engineGamesAsSaves(await findStoredDocs(db.engineGames, { seasonGameId: "" }));

/** The games that go on from this save of the old engine, last played first. */
export const findCarriedFrom = async (
  db: BallgameDb,
  saveId: string,
): Promise<EngineGameRecord[]> =>
  (await findStoredDocs(db.engineGames, { seasonGameId: "" }))
    .filter(({ body }) => body.app?.carriedFrom === saveId)
    .sort((a, b) => b.updated - a.updated);

/** Tells a save that comes back from a file from one that was moved and not deleted yet. */
export const forgetCarriedAt = async (db: BallgameDb, saveId: string): Promise<void> => {
  for (const { id } of await findCarriedFrom(db, saveId))
    await writeStoredDoc(db.engineGames, id, (game) => {
      if (game?.body.app?.carriedAt === undefined) return null;
      const { carriedAt: _, ...app } = game.body.app;
      return { ...game, body: { ...game.body, app } };
    });
};

/** Whether any game on the new engine is stored. */
export const hasEngineGames = async (db: BallgameDb): Promise<boolean> =>
  (await db.engineGames.findOne().exec()) !== null;

/** Deletes the events of a game. */
export const removeHalves = async (db: BallgameDb, id: string): Promise<void> => {
  for (const half of await findStoredDocs(db.engineEvents, { gameId: id }))
    await removeStoredDoc(db.engineEvents, half.id, { events: [] });
};

/** Deletes a game and its events, if it is there. */
export const removeEngineGame = async (db: BallgameDb, id: string): Promise<void> => {
  await removeHalves(db, id);
  const emptied = { body: {} } as Partial<EngineGameRecord>;
  await removeStoredDoc(db.engineGames, id, emptied);
  // A save may have added one just before the game went.
  await removeHalves(db, id);
};

const EXPORT_KEY = "ballgame:engine-game:v3";
export const ENGINE_EXPORT_VERSION = 3;
/** The engine's `SAVE_FORMAT`, which can't be imported here. */
export const KNOWN_SAVE_FORMAT = 1;

const signatureOf = (header: unknown, events: unknown): string =>
  fnv1a(EXPORT_KEY + JSON.stringify({ header, events }));

/** The game as a file, or null when no game on the new engine has this id. */
export const exportEngineGame = async (db: BallgameDb, id: string): Promise<string | null> => {
  const [record] = await readStoredDocs(db.engineGames, [id]);
  if (!record) return null;
  const { seasonGameId, status, updated, format, body } = record;
  const header: EngineGameRecord = { id, seasonGameId, status, updated, format, body };
  const events = (await findStoredDocs(db.engineEvents, { gameId: id })).map(
    ({ id: halfId, gameId, inning, batting, events: happened }): EngineEventsRecord => ({
      id: halfId,
      gameId,
      inning,
      batting,
      events: happened,
    }),
  );
  const sig = signatureOf(header, events);
  const appVersion = import.meta.env?.VITE_APP_VERSION;
  return JSON.stringify(
    { version: ENGINE_EXPORT_VERSION, appVersion, header, events, sig },
    null,
    2,
  );
};

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

export interface EngineGameFile {
  game: EngineGameRecord;
  events: EngineEventsRecord[];
  save: SaveRecord;
}

/** Checks a file made by `exportEngineGame`. Throws what is wrong with it. */
export const readEngineGameFile = (bundle: Record<string, unknown>): EngineGameFile => {
  const { sig } = bundle;
  const game = bundle["header"] as EngineGameRecord;
  const events = bundle["events"] as EngineEventsRecord[];
  if (sig !== signatureOf(game, events))
    throw new Error("Save signature mismatch — file may be corrupted or from a different app");
  const isWhole =
    isObject(game) &&
    typeof game.id === "string" &&
    ["live", "final", "settled"].includes(game.status) &&
    isObject(game.body) &&
    isObject(game.body.game) &&
    Array.isArray(events) &&
    events.every((half) => isObject(half) && half.gameId === game.id && Array.isArray(half.events));
  if (isWhole && !(game.format <= KNOWN_SAVE_FORMAT))
    throw new Error(
      "This save was created with a newer version of the app. Update first to import.",
    );
  const save = isWhole ? engineGameAsSave(game) : null;
  if (!save) throw new Error("Invalid save data");
  return { game, events, save };
};

/**
 * Stores a game from a file, in the place of one with the same id. That one stays as it is when
 * the game can't be stored.
 */
export const storeEngineGameFile = async (
  db: BallgameDb,
  { game, events }: EngineGameFile,
): Promise<void> => {
  // An old save that is still here has other plays than the file, so it may not go as moved.
  const { carriedAt: _, ...app } = game.body.app ?? {};
  const stored = { ...game, updated: Date.now(), body: { ...game.body, app } };
  await writeStoredDoc(db.engineGames, game.id, () => stored);
  const inFile = new Set(events.map(({ id }) => id));
  const before = await findStoredDocs(db.engineEvents, { gameId: game.id });
  for (const { id } of before)
    if (!inFile.has(id)) await removeStoredDoc(db.engineEvents, id, { events: [] });
  for (const half of events) await writeStoredDoc(db.engineEvents, half.id, () => half);
};
