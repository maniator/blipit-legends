import * as React from "react";

import {
  type DecisionType,
  type Strategy,
  useGameContext,
  useSimulationCommandReader,
} from "@feat/gameplay/context/index";

import { getNotificationActions } from "./notificationHelpers";
import { sendPinchHitter } from "./sendPinchHitter";

interface NotificationMessage {
  type?: string;
  gameInstanceId?: string;
  pitchKey?: number;
  payload?: DecisionType;
  action?: string;
}

// A save or roster change can replace a prompt without changing the pitch key.
const matchesDecision = (current: DecisionType, source?: DecisionType) => {
  if (source?.kind !== current.kind) return false;
  if (current.kind === "steal" || current.kind === "ibb_or_steal")
    return (
      (source.kind === "steal" || source.kind === "ibb_or_steal") &&
      current.base === source.base &&
      current.successPct === source.successPct
    );
  if (current.kind === "pinch_hitter")
    return (
      source.kind === "pinch_hitter" &&
      current.teamIdx === source.teamIdx &&
      current.lineupIdx === source.lineupIdx &&
      Array.isArray(source.candidates) &&
      current.candidates.length === source.candidates.length &&
      current.candidates.every((candidate, i) => candidate.id === source.candidates[i]?.id)
    );
  return true;
};

export function useNotificationActions(
  decision: DecisionType | null,
  strategy: Strategy,
  onFocus: () => void,
) {
  const { dispatch, gameInstanceId, pitchKey } = useGameContext();
  const commands = useSimulationCommandReader();
  const receive = React.useEffectEvent((event: MessageEvent<NotificationMessage>) => {
    // A service worker may send an empty origin. Reject an explicit foreign one.
    if (event.origin && event.origin !== window.location.origin) return;
    const message = event.data;
    if (
      message?.type !== "NOTIFICATION_ACTION" ||
      typeof message.action !== "string" ||
      !decision ||
      (commands && commands.readLatest().pendingDecision !== decision) ||
      message.gameInstanceId !== gameInstanceId ||
      message.pitchKey !== pitchKey ||
      !matchesDecision(decision, message.payload)
    )
      return;

    // Only the button name comes from the notification. Use live game data
    // for every command, including the current strategy and bench player.
    const { action } = message;
    if (action === "focus") return onFocus();
    if (!getNotificationActions(decision).some((option) => option.action === action)) return;
    if (action === "skip") return dispatch({ type: "skip_decision" });
    if (action === "ibb") return dispatch({ type: "intentional_walk" });
    switch (decision.kind) {
      case "steal":
      case "ibb_or_steal":
        return dispatch({
          type: "steal_attempt",
          payload: { base: decision.base, successPct: decision.successPct },
        });
      case "bunt":
        return dispatch({ type: "bunt_attempt", payload: { strategy } });
      case "count30":
      case "count02":
        return dispatch({ type: "set_one_pitch_modifier", payload: action });
      case "defensive_shift":
        return dispatch({ type: "set_defensive_shift", payload: action === "shift_on" });
      case "pinch_hitter": {
        if (!decision.candidates.length)
          return dispatch({
            type: "set_pinch_hitter_strategy",
            payload: action.slice("ph_".length),
          });
        const player = decision.candidates[Number(action.slice("sub_".length))];
        return sendPinchHitter(dispatch, decision.teamIdx, decision.lineupIdx, player.id);
      }
    }
  });

  React.useEffect(() => {
    const worker = navigator.serviceWorker;
    if (!worker) return;
    const handleMessage = (event: MessageEvent) => receive(event);
    worker.addEventListener("message", handleMessage);
    return () => worker.removeEventListener("message", handleMessage);
  }, []);
}
