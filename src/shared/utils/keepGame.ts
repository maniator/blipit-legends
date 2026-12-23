const KEEP_GAME = "blipit:keep-game";

/** Asks the game on screen to save itself now. @returns False when it could not. */
export const askToKeepGame = (): boolean =>
  window.dispatchEvent(new Event(KEEP_GAME, { cancelable: true }));

/** Saves when asked. `keep` returns false when that failed. @returns What stops listening. */
export const keepGameWhenAsked = (keep: () => boolean | void): (() => void) => {
  const handleAsk = (event: Event) => {
    if (keep() === false) event.preventDefault();
  };
  window.addEventListener(KEEP_GAME, handleAsk);
  return () => window.removeEventListener(KEEP_GAME, handleAsk);
};
