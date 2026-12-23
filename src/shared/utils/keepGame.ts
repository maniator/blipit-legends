const KEEP_GAME = "blipit:keep-game";

/** What saving came to: false when it failed. Nothing means that there was no game to save. */
type Kept = boolean | void;

/** Asks the game on screen to save itself now. @returns False when it could not. */
export const askToKeepGame = async (): Promise<boolean> => {
  const answers: (Kept | Promise<Kept>)[] = [];
  window.dispatchEvent(new CustomEvent(KEEP_GAME, { detail: answers }));
  return (await Promise.all(answers)).every((isKept) => isKept !== false);
};

/** Saves when asked. `keep` never rejects. @returns What stops listening. */
export const keepGameWhenAsked = (keep: () => Kept | Promise<Kept>): (() => void) => {
  const handleAsk = (event: Event) => {
    (event as CustomEvent<(Kept | Promise<Kept>)[]>).detail.push(keep());
  };
  window.addEventListener(KEEP_GAME, handleAsk);
  return () => window.removeEventListener(KEEP_GAME, handleAsk);
};
