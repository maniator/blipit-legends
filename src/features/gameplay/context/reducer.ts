import type { GameAction, State } from "./gameStateTypes";
import { handleLifecycleAction } from "./handlers/lifecycle";
import { handleSetupAction } from "./handlers/setup";
import type { LogAction } from "./logReducer";
import { applyHandlersInOrder } from "./reducerHelpers";

/**
 * Lifecycle and team setup still pass after the last out, so a save can be loaded
 * or a new game can be configured on the post-game screen.
 */
export const canProcessActionAfterGameOver = (action: GameAction): boolean =>
  ["setTeams", "reset", "restore_game"].includes(action.type);

const reducer = (_dispatchLogger: (action: LogAction) => void) => {
  return function reduce(state: State, action: GameAction): State {
    if (state.gameOver && !canProcessActionAfterGameOver(action)) return state;
    try {
      return applyHandlersInOrder(state, action, [handleLifecycleAction, handleSetupAction]);
    } catch {
      // Play is no longer resolved here. Anything else leaves the picture unchanged.
      return state;
    }
  };
};

export default reducer;
