import type { ClosedHalf, Running } from "@blipit/engine";
import { appLog } from "@shared/utils/logger";

import type { EngineGameStoreApi } from "./engineGameStore";

/** At fast speeds a game is stored at most this often. */
export const SAVE_EVERY_MS = 1_000;

interface GameSaverOptions {
  store: Pick<EngineGameStoreApi, "keep">;
  /** Told once when the game can't be stored, and not again until it could be. */
  onProblem: () => void;
}

export interface GameSaver {
  /** Call it with everything `keepUp` returns: the half innings it closed are there only once. */
  keep: (running: Running) => void;
  /**
   * Stores the latest state right away. Wait for it after an answer and before its result shows,
   * so that closing the app can't be used to try a decision again. Never rejects: a full device
   * doesn't stop a game.
   */
  flush: () => Promise<void>;
}

/** Stores a game while it is played: soon after each change, one write at a time. */
export const createGameSaver = ({ store, onProblem }: GameSaverOptions): GameSaver => {
  let latest: Running | null = null;
  let closed: ClosedHalf[] = [];
  let timer: ReturnType<typeof setTimeout> | null = null;
  let lastWrite = -Infinity;
  let writing: Promise<void> = Promise.resolve();
  let failing = false;

  const write = async () => {
    if (!latest) return;
    const running = { ...latest, closed };
    latest = null;
    closed = [];
    lastWrite = Date.now();
    try {
      await store.keep(running);
      failing = false;
    } catch (err) {
      appLog.warn("[gameSaver] could not store the game:", err);
      // Whatever came after it is newer, but these half innings are still to be stored.
      latest ??= running;
      closed = [...running.closed, ...closed];
      if (!failing) onProblem();
      failing = true;
    }
  };

  const flush = () => {
    if (timer) clearTimeout(timer);
    timer = null;
    writing = writing.then(write);
    return writing;
  };

  return {
    keep: (running) => {
      latest = running;
      closed = [...closed, ...running.closed];
      timer ??= setTimeout(() => void flush(), Math.max(0, lastWrite + SAVE_EVERY_MS - Date.now()));
    },
    flush,
  };
};
