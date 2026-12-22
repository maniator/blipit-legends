import { openBook, writeBook } from "../book";
import type { Advance, Book, Game, GameEvent, PlayerId, Setup } from "../contract";
import { ENGINE_VERSION } from "../steps";

/** Layout of a saved game. Goes up when a field changes meaning; old layouts are then upgraded. */
export const SAVE_FORMAT = 1;

/** A game with its box score and the events of the half inning being played. */
export interface Running {
  game: Game;
  book: Book;
  current: GameEvent[];
  /** Half innings that ended in the last `keepUp`, for the app to file away. */
  closed: GameEvent[][];
}

/** One whole game as plain data, small enough to be written after every pitch. */
export interface SavedGame {
  format: number;
  /** Engine version that made it. */
  engine: string;
  setup: Setup;
  /** Where the game stands. Null once it is over. */
  snapshot: Omit<Game, "setup"> | null;
  current: GameEvent[];
  book: Book;
}

/** What a finished game leaves for a season: who pitched, and how much. */
export interface Workload {
  side: 0 | 1;
  pitcher: PlayerId;
  pitches: number;
  outs: number;
  started: boolean;
}

export const startRunning = (game: Game): Running => ({
  game,
  book: openBook(game.setup),
  current: [],
  closed: [],
});

/** Tracks are only for the picture and far bigger than the rest, so they are never saved. */
const withoutTrack = (e: GameEvent): GameEvent =>
  e.type === "playOver" && e.track ? { ...e, track: null } : e;

/** Adds what `advance` returned. Only the half inning in progress stays in `current`. */
export const keepUp = (running: Running, { game, events }: Advance): Running => {
  const closed: GameEvent[][] = [];
  let current = [...running.current];
  for (const e of events) {
    current.push(e);
    if (e.type !== "halfEnd" && e.type !== "gameEnd") continue;
    closed.push(current.map(withoutTrack));
    current = [];
  }
  return { game, book: writeBook(running.book, events), current, closed };
};

export const saveGame = ({ game, book, current }: Running): SavedGame => {
  const { setup, ...now } = game;
  const { phase } = now;
  const snapshot = {
    ...now,
    phase:
      phase.at === "live" && phase.play.track
        ? { ...phase, play: { ...phase.play, track: { ...phase.play.track, rows: [] } } }
        : phase.at === "dead" && phase.play?.track
          ? { ...phase, play: { ...phase.play, track: null } }
          : phase,
  };
  return {
    format: SAVE_FORMAT,
    engine: game.engine,
    setup,
    snapshot: phase.at === "final" ? null : snapshot,
    current: current.map(withoutTrack),
    book,
  };
};

export type Opened =
  | { ok: true; running: Running }
  | { ok: false; why: "newer" | "finished" | "damaged" };

const isObject = (value: unknown): value is Record<string, unknown> =>
  value !== null && typeof value === "object" && !Array.isArray(value);

/**
 * Opens a saved game to play on. Never throws: a file from a newer app, a finished game and a
 * broken one each say so. A game from an older engine goes on under this one.
 */
export const openSaved = (saved: unknown): Opened => {
  if (!isObject(saved) || typeof saved.format !== "number") return { ok: false, why: "damaged" };
  if (saved.format > SAVE_FORMAT) return { ok: false, why: "newer" };
  const { setup, snapshot, book, current } = saved as unknown as SavedGame;
  if (snapshot === null && isObject(book)) return { ok: false, why: "finished" };
  if (!isObject(setup) || !isObject(snapshot) || !isObject(book) || !Array.isArray(current))
    return { ok: false, why: "damaged" };
  // The book and the game are saved together, so they must have counted the same events.
  if (book.next !== snapshot.nextEvent) return { ok: false, why: "damaged" };
  return {
    ok: true,
    running: { game: { ...snapshot, engine: ENGINE_VERSION, setup }, book, current, closed: [] },
  };
};

export const workloads = (book: Book): Workload[] =>
  ([0, 1] as const).flatMap((side) =>
    book.teams[side].mound.map((pitcher, i) => {
      const { pitches, outs } = book.teams[side].pitchers[pitcher]!;
      return { side, pitcher, pitches, outs, started: i === 0 };
    }),
  );
