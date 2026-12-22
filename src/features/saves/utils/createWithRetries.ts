import { appLog } from "@shared/utils/logger";

const RETRY_MS = 5_000;
/** Once its game was left, in tries. After that the player has long been told that it is lost. */
const MOST_AFTER_LEAVING = 12;

/**
 * Makes the save of a game that has just started, and keeps trying while it fails: on a full
 * device there may be room later in the game, and without a save nothing of it is kept.
 *
 * @param isPlayed Whether the game is still on the screen.
 */
export const createWithRetries = async (
  create: () => Promise<string>,
  isPlayed: () => boolean,
): Promise<string> => {
  let isFirst = true;
  for (let left = MOST_AFTER_LEAVING; ; ) {
    try {
      return await create();
    } catch (err: unknown) {
      if (isFirst) appLog.error("The new game could not be saved yet", err);
      isFirst = false;
      if (!isPlayed() && --left < 0) throw err;
    }
    await new Promise((resolve) => setTimeout(resolve, RETRY_MS));
  }
};
