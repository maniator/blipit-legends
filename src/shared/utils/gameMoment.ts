/**
 * What is going on in the game on screen, for things outside the game that shouldn't get in its
 * way, such as the notice of a new version. Null while no game has told.
 */
export type GameMoment = "opening" | "none" | "play" | "decision" | "break" | "over";

let moment: GameMoment | null = null;
const listeners = new Set<() => void>();

export const setGameMoment = (next: GameMoment | null): void => {
  moment = next;
  for (const notify of listeners) notify();
};

export const getGameMoment = (): GameMoment | null => moment;

export const subscribeToGameMoment = (notify: () => void): (() => void) => {
  listeners.add(notify);
  return () => listeners.delete(notify);
};
