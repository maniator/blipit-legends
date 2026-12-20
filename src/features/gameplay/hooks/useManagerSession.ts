import * as React from "react";

import type { PinchHitterCandidate, State } from "@feat/gameplay/context/index";

import type { StateSnapshot } from "@storage/types";

import { useGameRefs } from "./useGameRefs";
import type { useManagerSettings } from "./useManagerSettings";

const ANSWERED = { kind: "answered" } as const;

/** Share one answer and one unconfirmed selection between controls and save writers. */
export const useManagerSession = (
  game: State,
  managerModeAllowed: boolean,
  settings?: ReturnType<typeof useManagerSettings>,
) => {
  const [candidate, selectCandidate] = React.useState<PinchHitterCandidate>();
  const [answeredOnRestore, setAnsweredOnRestore] = React.useState(false);
  const { skipDecision } = useGameRefs(game, answeredOnRestore);
  // Repeated freeze and pagehide events share the same checkpoint input.
  const selectedHitter = React.useMemo(
    () => candidate && ({ kind: "pinch_hitter", benchPlayerId: candidate.id } as const),
    [candidate],
  );

  const restoreInput = React.useCallback((snapshot: StateSnapshot, hasTeam: boolean) => {
    const { state } = snapshot;
    const input = hasTeam && !state.gameOver ? snapshot.managerInput : undefined;
    const decision = state.pendingDecision;
    setAnsweredOnRestore(input?.kind === "answered" && !decision);
    selectCandidate(
      input?.kind === "pinch_hitter" &&
        decision?.kind === "pinch_hitter" &&
        decision.teamIdx === state.atBat &&
        decision.lineupIdx === state.batterIndex?.[state.atBat]
        ? decision.candidates.find((player) => player.id === input.benchPlayerId)
        : undefined,
    );
  }, []);

  const captureInput = (latest: State): StateSnapshot["managerInput"] => {
    // The command reader can be ahead of React during a page hide or a save.
    if (
      !managerModeAllowed ||
      latest.gameOver ||
      latest.gameInstanceId !== game.gameInstanceId ||
      latest.inning !== game.inning ||
      latest.atBat !== game.atBat ||
      latest.batterIndex[latest.atBat] !== game.batterIndex[game.atBat]
    )
      return;

    const decision = latest.pendingDecision;
    if (decision?.kind === "pinch_hitter" && candidate && decision.candidates.includes(candidate))
      return selectedHitter;
    if (!decision && (skipDecision || game.pendingDecision)) return ANSWERED;
  };

  return {
    settings,
    skipDecision,
    selection: { candidate, selectCandidate },
    captureInput,
    restoreInput,
  };
};

export const ManagerSession = React.createContext<ReturnType<typeof useManagerSession> | null>(
  null,
);
