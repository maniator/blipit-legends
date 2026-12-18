import * as React from "react";

import type { BroadcastPacing } from "@feat/gameplay/broadcast/model/pacing";
import type { LogAction } from "@feat/gameplay/context/index";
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
): void => {
  const { cue } = useOutcomeCue(presentationPacing);
  const log = React.useCallback(
    (msg: string) => dispatchLog({ type: "log", payload: msg }),
    [dispatchLog],
  );

  const prevInningSignatureRef = React.useRef(`${inning}-${atBat}`);

  React.useEffect(() => {
    const sig = `${inning}-${atBat}`;
    if (sig !== prevInningSignatureRef.current) {
      prevInningSignatureRef.current = sig;
      if (inning === 7 && atBat === 1) {
        log("⚾ Seventh inning stretch! Take me out to the ball game!");
        cue(play7thInningStretch);
      }
    }
  }, [inning, atBat, log, cue]);

  const prevGameOverRef = React.useRef(gameOver);
  React.useEffect(() => {
    if (!prevGameOverRef.current && gameOver) {
      cue(playVictoryFanfare);
    }
    prevGameOverRef.current = gameOver;
  }, [gameOver, cue]);
};
