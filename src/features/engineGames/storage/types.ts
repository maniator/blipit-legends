import type { GameEvent, SavedGame, Side } from "@blipit/engine";
import type { State } from "@feat/gameplay/context/gameStateTypes";
import type { GameSaveSetup } from "@feat/saves/storage/types";

/** `settled` means that everything that follows from the final result has been stored too. */
export type EngineGameStatus = "live" | "final" | "settled";

/** What the screens need to show a game again, and the engine doesn't hold. */
export interface EngineGameApp {
  name: string;
  /** As the player sees it. The engine's own copy is a number. */
  seed: string;
  createdAt: number;
  setup: GameSaveSetup;
  /** The state that the screens show. It is stored with the game, so the two always agree. */
  view: State;
  /** The id of a previous version's game that this one goes on from. */
  carriedFrom?: string;
  /** When that game had last been saved, as long as it may still have to be deleted. */
  carriedAt?: number;
}

export interface EngineGameBody {
  /** What the engine's `saveGame` returned. Only `openSaved` may look inside its snapshot. */
  game: SavedGame;
  /** What the app adds: an `EngineGameApp` for a game that was on screen. */
  app: Partial<EngineGameApp>;
  /** The events didn't match the box score, so they weren't deleted when the game was settled. */
  eventsKept?: true;
}

/** One game on the engine, from the first pitch to the final result. */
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
