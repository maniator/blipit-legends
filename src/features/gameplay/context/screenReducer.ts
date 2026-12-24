import type { GameAction, State } from "./gameStateTypes";
import { handleLifecycleAction } from "./handlers/lifecycle";
import { handleSetupAction } from "./handlers/setup";

/**
 * Prepares the screen-facing State that the engine adapter starts from.
 *
 * Gameplay actions are owned by @blipit/engine and must never be applied here.
 */
export const screenReducer = (state: State, action: GameAction): State =>
  handleLifecycleAction(state, action) ?? handleSetupAction(state, action) ?? state;
