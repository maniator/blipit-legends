import type { SaveRecord } from "@storage/types";

/**
 * Where the game on screen stood when its page went away.
 *
 * A page that reloads has no time left to write to the database, so this goes to the tab's
 * session storage, which is written at once and is still there after the reload.
 */
export type LeftGame = Required<
  Pick<SaveRecord, "id" | "seed" | "progressIdx" | "setup" | "stateSnapshot">
>;

const LEFT_KEY = "gameLeft";

export const forgetLeftGame = (): void => {
  try {
    sessionStorage.removeItem(LEFT_KEY);
  } catch {
    // Storage is blocked, so nothing was kept either.
  }
};

/** @returns False when it could not be kept. An older position is dropped then. */
export const keepLeftGame = (game: LeftGame): boolean => {
  try {
    sessionStorage.setItem(LEFT_KEY, JSON.stringify(game));
    return true;
  } catch {
    forgetLeftGame();
    return false;
  }
};

export const readLeftGame = (): LeftGame | null => {
  try {
    const game = JSON.parse(sessionStorage.getItem(LEFT_KEY) ?? "null");
    return game?.id && game.seed && game.setup && game.stateSnapshot?.state ? game : null;
  } catch {
    return null;
  }
};
