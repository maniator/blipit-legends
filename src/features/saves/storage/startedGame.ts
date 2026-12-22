import type { ExhibitionGameSetup } from "@storage/types";

/**
 * The game that was just started, kept until its save is written.
 *
 * Writing the first save takes a moment, longer on a slow phone, and a page that is reloaded in
 * that moment has nothing to continue. The game then starts again from the same seed, so it
 * goes the same way. It is kept per tab, which is where a reload happens.
 */
export interface StartedGame {
  saveId: string;
  /** The id its career stats are stored under, so that starting it again counts it once. */
  gameInstanceId: string;
  setup: ExhibitionGameSetup & { seed: string };
}

const STARTED_KEY = "gameBeingSaved";

export const keepStartedGame = (game: StartedGame): void => {
  try {
    sessionStorage.setItem(STARTED_KEY, JSON.stringify(game));
  } catch {
    // Storage is blocked or full. The game itself does not need it.
  }
};

export const readStartedGame = (): StartedGame | null => {
  try {
    const game = JSON.parse(sessionStorage.getItem(STARTED_KEY) ?? "null");
    return game?.saveId && game.gameInstanceId && game.setup?.seed && game.setup.playerOverrides
      ? game
      : null;
  } catch {
    return null;
  }
};

/** Call once the game is saved, or when another game takes its place (without `saveId`). */
export const forgetStartedGame = (saveId?: string): void => {
  if (saveId !== undefined && readStartedGame()?.saveId !== saveId) return;
  try {
    sessionStorage.removeItem(STARTED_KEY);
  } catch {
    // Storage is blocked, so nothing was kept either.
  }
};
