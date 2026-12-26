import { appLog } from "@shared/utils/logger";

const RETRY_MS = 5_000;
/** Once its game was left, in tries. After that the player has long been told that it is lost. */
const MOST_AFTER_LEAVING = 12;

/** The latest attempt for each key. A game that is opened again starts a new one. */
const attempts = new Map<string, symbol>();

/**
 * Repeats a write that nothing else would make up for, until it works: on a full device there may
 * be room later in the game.
 *
 * @param key What is written. An earlier attempt with the same key ends, and rejects.
 * @param isPlayed Whether the game is still on the screen. If not, it gives up after a minute.
 */
export const keepTrying = async <T>(
  key: string,
  write: () => Promise<T>,
  isPlayed: () => boolean,
): Promise<T> => {
  const mine = Symbol(key);
  attempts.set(key, mine);
  const isLatest = () => attempts.get(key) === mine;
  try {
    let isFirst = true;
    for (let left = MOST_AFTER_LEAVING; ; ) {
      try {
        const result = await write();
        if (isLatest()) return result;
      } catch (err: unknown) {
        if (isFirst) appLog.error(`Could not write ${key} yet`, err);
        isFirst = false;
        if (!isPlayed() && --left < 0) throw err;
      }
      if (isLatest()) await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
      if (!isLatest()) throw new Error(`Another attempt took over ${key}`);
    }
  } finally {
    if (isLatest()) attempts.delete(key);
  }
};
