import { appLog } from "@shared/utils/logger";

/** Which conversations this listener has already heard, and how long ago. */
export interface BanterHistory {
  /** Start or rejoin a game. */
  open(gameId: string): void;
  /** Games since this was last heard: 0 is this game, null is never. */
  gamesAgo(id: string): number | null;
  heard(id: string): void;
}

interface Saved {
  game: number;
  gameId: string;
  /** Exchange id to the number of the game it was last heard in. */
  last: Record<string, number>;
}

const KEY = "broadcastBanterHeard";
const EMPTY: Saved = { game: 0, gameId: "", last: {} };

const history = (load: () => Saved, save: (state: Saved) => void): BanterHistory => {
  let state = load();
  return {
    open(gameId) {
      state = load();
      if (state.gameId !== gameId) state = { ...state, game: state.game + 1, gameId };
    },
    gamesAgo: (id) => (id in state.last ? state.game - state.last[id] : null),
    heard(id) {
      state = { ...state, last: { ...state.last, [id]: state.game } };
      save(state);
    },
  };
};

export const createHistory = (): BanterHistory => {
  let kept = EMPTY;
  return history(
    () => kept,
    (state) => void (kept = state),
  );
};

const isSaved = (value: unknown): value is Saved => {
  const v = value as Saved | null;
  return (
    typeof v?.game === "number" &&
    typeof v.gameId === "string" &&
    typeof v.last === "object" &&
    v.last !== null
  );
};

/** Remembered on this device, so the next game starts new conversations. */
export const createDeviceHistory = (): BanterHistory => {
  let kept = EMPTY;
  return history(
    () => {
      try {
        const value: unknown = JSON.parse(localStorage.getItem(KEY) ?? "null");
        if (isSaved(value)) kept = value;
      } catch (error) {
        appLog.warn("[broadcast] could not read what the booth has said before:", error);
      }
      return kept;
    },
    (state) => {
      kept = state;
      try {
        localStorage.setItem(KEY, JSON.stringify(state));
      } catch {
        // Storage is full or off: the booth still remembers until the page closes.
      }
    },
  );
};
