import type { GameEvent, SavedGame, Side } from "@blipit/engine";

/** `settled` means that everything that follows from the final result has been stored too. */
export type EngineGameStatus = "live" | "final" | "settled";

export interface EngineGameBody {
  /** What the engine's `saveGame` returned. Only `openSaved` may look inside its snapshot. */
  game: SavedGame;
  /** What the app needs for this game and the engine doesn't hold. Copied at the first pitch. */
  app: Record<string, unknown>;
  /** The events didn't match the box score, so they weren't deleted when the game was settled. */
  eventsKept?: true;
}

/** One game on the new engine, from the first pitch to the final result. */
export interface EngineGameRecord {
  /** For a league game this is the id of the scheduled game, so that a fixture can't have two. */
  id: string;
  /** The scheduled game, or "" for an exhibition game: an indexed field can't be null. */
  seasonGameId: string;
  status: EngineGameStatus;
  updated: number;
  /** Layout number of `body.game`. */
  format: number;
  body: EngineGameBody;
}

/** Everything that happened in one finished half inning. */
export interface EngineEventsRecord {
  id: string;
  gameId: string;
  inning: number;
  batting: Side;
  events: GameEvent[];
}
