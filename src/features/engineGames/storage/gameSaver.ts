import type { ClosedHalf, Running } from "@blipit/engine";
import { appLog } from "@shared/utils/logger";

import type { EngineGameStoreApi, NewEngineGame } from "./engineGameStore";
import type { EngineGameBody } from "./types";

/** At fast speeds a game is stored at most this often. */
export const SAVE_EVERY_MS = 1_000;
/** How soon a failed write is tried again when nothing happens in the game. */
export const RETRY_MS = 5_000;
/** How often a game that was left is tried again: for a minute, as there may be room soon. */
export const TRIES_ONCE_LEFT = 12;
/** The game goes on after this long, stored or not. */
export const MAX_WAIT_MS = 5_000;

interface GameSaverOptions {
  store: Pick<EngineGameStoreApi, "create" | "keep">;
  /** For a new game: what to store with it. Leave it out for a game that was opened. */
  begin?: Omit<NewEngineGame, "running">;
  /** Told once when the game can't be stored, and not again until it could be. */
  onProblem: () => void;
  /** Told when it could be stored again after a problem. */
  onRecovered?: () => void;
}

export interface GameSaver {
  /** Call it with everything `keepUp` returns: the half innings it closed are there only once. */
  keep: (running: Running, app?: EngineGameBody["app"]) => void;
  /**
   * Stores the latest state right away. Wait for it after an answer and before its result shows,
   * so that closing the app can't be used to try a decision again. Never rejects, and never takes
   * long: a full device or a stuck database doesn't stop a game.
   *
   * @returns Whether the latest state is stored. Some events may still have to be tried again.
   */
  flush: () => Promise<boolean>;
  /**
   * Stores what is left, for the last time. If that fails, it is tried again for a minute, until
   * `drop` is called.
   *
   * @returns Whether everything is stored, the events of every half inning included.
   */
  stop: () => Promise<boolean>;
  /** Stops without storing what is left. Resolves once nothing is being written any more. */
  drop: () => Promise<void>;
}

/** Stores a game while it is played: soon after each change, one write at a time. */
export const createGameSaver = ({
  store,
  begin,
  onProblem,
  onRecovered,
}: GameSaverOptions): GameSaver => {
  let isNew = begin !== undefined;
  let latest: Running | null = null;
  let latestApp: EngineGameBody["app"] | undefined;
  let closed: ClosedHalf[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastWrite = -Infinity;
  /** How far the stored game has got. */
  let storedUpTo = -1;
  let writing: Promise<void> = Promise.resolve();
  let isRetry = false;
  let failing = false;
  let stuck = false;
  let stopped = false;
  let dropped = false;
  let triesOnceLeft = TRIES_ONCE_LEFT;

  const reportProblem = () => {
    if (failing) return;
    failing = true;
    try {
      onProblem();
    } catch (err) {
      appLog.error("[gameSaver] onProblem failed:", err);
    }
  };

  const cancelTimer = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    isRetry = false;
  };

  /** Never rejects. */
  const write = async () => {
    if (!latest) return;
    const running = { ...latest, closed };
    const app = latestApp;
    latest = null;
    closed = [];
    lastWrite = Date.now();
    // Whatever came in meanwhile is newer, but these half innings are still to be stored.
    const tryAgain = (halves: ClosedHalf[]) => {
      latest ??= running;
      closed = [...halves, ...closed];
      if (timer || dropped || (stopped && triesOnceLeft-- <= 0)) return;
      timer = setTimeout(startWrite, RETRY_MS);
      isRetry = true;
    };
    try {
      if (isNew) {
        if (!(await store.create({ ...begin, ...(app && { app }), running }))) {
          appLog.warn("[gameSaver] there is a game with this id already, which is left alone");
          reportProblem();
          return;
        }
        isNew = false;
      }
      const result = await store.keep(running, app);
      if (!result.stored) {
        appLog.warn(`[gameSaver] the game was not stored: ${result.why}`);
        // Only half innings were left, and the game itself is safe.
        if (running.book.next !== storedUpTo) reportProblem();
        return;
      }
      if (failing) onRecovered?.();
      failing = false;
      storedUpTo = running.book.next;
      if (result.unstored.length > 0) tryAgain(result.unstored);
    } catch (err) {
      appLog.warn("[gameSaver] could not store the game:", err);
      if (running.book.next !== storedUpTo) reportProblem();
      tryAgain(running.closed);
    }
  };

  function startWrite() {
    cancelTimer();
    writing = writing.then(write).then(() => {
      stuck = false;
    });
  }

  const flush = async () => {
    startWrite();
    // The game has waited once for the write that never ends.
    if (stuck) return false;
    let giveUp: ReturnType<typeof setTimeout> | undefined;
    const tooLong = new Promise<false>((resolve) => {
      const wait = () => {
        const due = Date.now() + MAX_WAIT_MS;
        giveUp = setTimeout(() => {
          // A phone froze the page meanwhile, so the write has hardly had any time.
          if (Date.now() - due > MAX_WAIT_MS) return wait();
          stuck = true;
          reportProblem();
          resolve(false);
        }, MAX_WAIT_MS);
      };
      wait();
    });
    const isStored = await Promise.race([writing.then(() => !failing), tooLong]);
    clearTimeout(giveUp);
    return isStored;
  };

  return {
    keep: (running, app) => {
      if (stopped) return;
      latest = running;
      latestApp = app;
      closed = [...closed, ...running.closed];
      if (isRetry) cancelTimer();
      const wait = lastWrite + SAVE_EVERY_MS - Date.now();
      // Never longer than that, also when somebody sets the clock back.
      timer ??= setTimeout(startWrite, Math.min(SAVE_EVERY_MS, Math.max(0, wait)));
    },
    flush,
    stop: async () => {
      stopped = true;
      const isStored = await flush();
      if (!isStored || !latest) return isStored;
      // Some half innings were refused.
      return (await flush()) && !latest;
    },
    drop: () => {
      stopped = true;
      dropped = true;
      latest = null;
      closed = [];
      cancelTimer();
      return writing;
    },
  };
};
