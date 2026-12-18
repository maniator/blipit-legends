import * as React from "react";

import type { BroadcastPacing } from "@feat/gameplay/broadcast/model/pacing";
import { type LogAction, useSimulationCommandReader } from "@feat/gameplay/context/index";
import { play7thInningStretch, playVictoryFanfare } from "@feat/gameplay/utils/announce";

import { useOutcomeCue } from "./useOutcomeCue";

/**
 * Plays audio for special game moments: 7th inning stretch and victory fanfare.
 * No longer manages pause state — the scheduler handles that internally.
 */
export const useGameAudio = (
  inning: number,
  atBat: number,
  gameOver: boolean,
  dispatchLog: (action: LogAction) => void,
  presentationPacing?: BroadcastPacing,
  stadium: Pick<BroadcastPacing, "hasStadiumMusic"> | undefined = presentationPacing,
): void => {
  const { cue, event } = useOutcomeCue(presentationPacing);
  // A restored inning or FINAL snapshot has no new play to celebrate.
  const live = useSimulationCommandReader() === null || event !== null;
  const log = React.useCallback(
    (msg: string) => dispatchLog({ type: "log", payload: msg }),
    [dispatchLog],
  );

  const prevInningSignatureRef = React.useRef(`${inning}-${atBat}`);

  React.useEffect(() => {
    const sig = `${inning}-${atBat}`;
    if (sig !== prevInningSignatureRef.current) {
      prevInningSignatureRef.current = sig;
      if (live && inning === 7 && atBat === 1) {
        log("⚾ Seventh inning stretch! Take me out to the ball game!");
        cue(() => {
          if (!stadium?.hasStadiumMusic?.()) play7thInningStretch();
        });
      }
    }
  }, [inning, atBat, log, cue, live, stadium]);

  const prevGameOverRef = React.useRef(gameOver);
  React.useEffect(() => {
    if (live && !prevGameOverRef.current && gameOver) {
      cue(() => {
        if (!stadium?.hasStadiumMusic?.()) playVictoryFanfare();
      });
    }
    prevGameOverRef.current = gameOver;
  }, [gameOver, cue, live, stadium]);
};
