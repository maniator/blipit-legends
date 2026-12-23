import { openSaved, type Running, SAVE_FORMAT, type SavedGame, saveGame } from "@blipit/engine";
import { scheduledTimeOfDay } from "@blipit/league";
import { claimGame, type GameClaim } from "@feat/engineGames/storage/claimGame";
import { EngineGameStore } from "@feat/engineGames/storage/engineGameStore";
import { createGameSaver, type GameSaver } from "@feat/engineGames/storage/gameSaver";
import type { EngineGameApp } from "@feat/engineGames/storage/types";
import type {
  GameKeeper,
  GameLabels,
  NewEngine,
  NewGame,
  OnSaving,
  OpenedGame,
} from "@feat/gameplay/context/newEngine";
import { SaveStore } from "@feat/saves/storage/saveStore";
import { appLog } from "@shared/utils/logger";

import type { Session } from "./sessionType";

/** Settles once the games that this tab has left are stored and can be claimed again. */
let lettingGo: Promise<unknown> = Promise.resolve();

/** Games that were left and could not be stored yet. They are still tried for a while. */
const leftUnstored = new Map<string, GameSaver>();

/** Whoever opens such a game again gets its last position, and is the only one to store it. */
const finishLeft = async (id: string): Promise<void> => {
  const saver = leftUnstored.get(id);
  if (!saver) return;
  leftUnstored.delete(id);
  await saver.flush();
  await saver.drop();
};

const exists = async (id: string): Promise<boolean> =>
  (await EngineGameStore.read(id)) !== undefined;

const appOf = ({ view }: NewGame, labels: GameLabels): EngineGameApp => ({ ...labels, view });

interface KeeperOptions {
  id: string;
  claim: Promise<GameClaim | null>;
  onSaving: OnSaving;
  /** Set for a game that isn't in the database yet. */
  begin?: EngineGameApp;
}

const makeKeeper = ({ id, claim, onSaving, begin }: KeeperOptions): GameKeeper => {
  let isStored = begin === undefined;
  /** Deleted while it was played, or pushed out by a newer save. */
  let isGone = false;
  let handedIn = 0;
  let ended: Promise<void> | null = null;
  const store: Parameters<typeof createGameSaver>[0]["store"] = {
    create: async (game) => {
      // A league game is no save, so it takes the place of none.
      const seasonGameId = begin?.setup.seasonGameId;
      isStored = seasonGameId
        ? await EngineGameStore.create({ ...game, seasonGameId })
        : await SaveStore.storeEngineGame(id, () => EngineGameStore.create(game));
      return isStored;
    },
    keep: async (running, app) => {
      const result = await EngineGameStore.keep(running, app);
      if (!result.stored && result.why === "missing") isGone = true;
      return result;
    },
  };
  const saver = createGameSaver({
    store,
    ...(begin && { begin: { app: begin } }),
    onProblem: () => onSaving(false),
    onRecovered: () => onSaving(true),
  });
  const letGo = (write: () => Promise<unknown>): Promise<void> => {
    ended ??= write()
      .then(() => claim)
      .then((claimed) => claimed?.release())
      .catch((err: unknown) => appLog.error(`Could not let go of game ${id}:`, err));
    lettingGo = Promise.all([lettingGo, ended]);
    return ended;
  };

  return {
    id,
    keep: (game, labels) => {
      const { running, closed } = game as Session;
      saver.keep({ ...running, closed: closed.slice(handedIn) }, appOf(game, labels));
      handedIn = closed.length;
    },
    flush: saver.flush,
    isGone: () => isGone,
    exists: () => exists(id),
    position: (game, { name, createdAt, seed, setup }) => {
      const { view, running } = game as Session;
      if (isGone || view.gameOver) return null;
      return {
        id,
        seed,
        progressIdx: view.pitchKey,
        setup,
        stateSnapshot: { state: view, rngState: null },
        engineGame: { game: saveGame(running), stored: isStored, name, createdAt },
      };
    },
    stop: () =>
      letGo(async () => {
        if (!(await saver.stop())) leftUnstored.set(id, saver);
      }),
    drop: () => letGo(saver.drop),
    settle: async () => {
      await letGo(saver.stop);
      await EngineGameStore.settle(id);
    },
  };
};

/** For a game that was over when it was opened: there is nothing left to store. */
const finishedKeeper = (id: string, claim: GameClaim): GameKeeper => {
  const release = () => claim.release();
  return {
    id,
    keep: () => {},
    flush: async () => true,
    isGone: () => false,
    exists: () => exists(id),
    position: () => null,
    stop: release,
    drop: release,
    settle: () => EngineGameStore.settle(id),
  };
};

export const beginKeeping: NewEngine["begin"] = (game, labels, onSaving) => {
  const { running } = game as Partial<Session>;
  if (!running) return null;
  const id = running.game.setup.gameId;
  const claim = claimGame(id).catch(() => null);
  const keeper = makeKeeper({ id, claim, onSaving, begin: appOf(game, labels) });
  keeper.keep(game, labels);
  void keeper.flush();
  return keeper;
};

type Stored = { game: SavedGame; app: Partial<EngineGameApp> };

/** A league game that was begun before the schedule had times is played at its time all the same. */
const withTimeOfDay = (
  view: EngineGameApp["view"],
  { setup, seed }: GameLabels,
): EngineGameApp["view"] =>
  view.timeOfDay || !setup.seasonGameId ? view : { ...view, timeOfDay: scheduledTimeOfDay(seed) };

type Playable = { running: Running | null; view: EngineGameApp["view"]; labels: GameLabels };

const read = ({ game, app }: Stored): Playable | "newer" | "damaged" => {
  const { view: stored, name = "", seed, createdAt = 0, setup } = app;
  if (game.format > SAVE_FORMAT) return "newer";
  if (!stored?.lineupOrder || !setup || seed === undefined) return "damaged";
  const labels = { name, seed, createdAt, setup };
  const view = withTimeOfDay(stored, labels);
  const opened = openSaved(game);
  if (opened.ok) return { running: opened.running, view, labels };
  if (opened.why === "finished") return { running: null, view, labels };
  return opened.why;
};

const open = async (
  save: Parameters<NewEngine["open"]>[0],
  claim: GameClaim,
  onSaving: OnSaving,
): Promise<OpenedGame> => {
  const { id, engineGame: left, setup, stateSnapshot, seed } = save;
  const record = await EngineGameStore.read(id);
  if (!record && (!left || left.stored)) return { ok: false, why: "missing" };

  const choices: Stored[] = record ? [{ game: record.body.game, app: record.body.app }] : [];
  // The page may have gone away before its last position could be written to the database.
  const isFurther =
    !record ||
    (record.status === "live" && left && left.game.book.next >= record.body.game.book.next);
  if (left && isFurther) {
    const { name, createdAt } = left;
    const app = { ...record?.body.app, name, createdAt, setup, seed, view: stateSnapshot?.state };
    choices.unshift({ game: left.game, app });
  }
  let found: ReturnType<typeof read> = "damaged";
  for (const choice of choices) {
    found = read(choice);
    if (typeof found !== "string") break;
  }
  if (typeof found === "string") return { ok: false, why: found };

  const { running, view, labels } = found;
  if (!running) {
    const settled = record?.status === "settled";
    // The app may have closed before the events of a counted game were deleted.
    if (settled)
      EngineGameStore.settle(id).catch((err: unknown) => {
        appLog.warn(`Could not clean up after game ${id}:`, err);
      });
    return {
      ok: true,
      game: { view, notes: [] },
      labels,
      keeper: finishedKeeper(id, claim),
      settled,
    };
  }
  const game: Session = { running, view, closed: [], notes: [] };
  const begin = record ? undefined : appOf(game, labels);
  const keeper = makeKeeper({ id, claim: Promise.resolve(claim), onSaving, begin });
  return { ok: true, game, labels, keeper, settled: true };
};

export const openStored: NewEngine["open"] = async (save, onSaving) => {
  await lettingGo;
  await finishLeft(save.id);
  let claim: GameClaim | null = null;
  try {
    claim = await claimGame(save.id);
    if (!claim) return { ok: false, why: "elsewhere" };
    const opened = await open(save, claim, onSaving);
    if (!opened.ok) await claim.release();
    return opened;
  } catch (err) {
    appLog.error(`Could not open game ${save.id}:`, err);
    await claim?.release();
    return { ok: false, why: "damaged" };
  }
};
