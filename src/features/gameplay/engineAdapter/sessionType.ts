import type { ClosedHalf, Running } from "@blipit/engine";
import type { NewGame } from "@feat/gameplay/context/newEngine";

/** A game on the new engine, with what only the engine's side knows. */
export interface Session extends NewGame {
  readonly running: Running;
  /** Half innings that ended since the game was started or opened, for the keeper to store. */
  readonly closed: readonly ClosedHalf[];
}
