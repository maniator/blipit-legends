import type { GameAction } from "@feat/gameplay/context/index";

/** Both the field and notification must replace the same lineup slot before play resumes. */
export function sendPinchHitter(
  dispatch: (action: GameAction) => void,
  teamIdx: 0 | 1,
  lineupIdx: number,
  benchPlayerId: string,
) {
  if (!benchPlayerId) return;
  dispatch({
    type: "make_substitution",
    payload: { teamIdx, kind: "batter", lineupIdx, benchPlayerId },
  });
  dispatch({ type: "set_pinch_hitter_strategy", payload: "contact" });
}
