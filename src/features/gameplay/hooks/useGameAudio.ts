import * as React from "react";

import { LogAction } from "@feat/gameplay/context/index";
import { play7thInningStretch, playVictoryFanfare } from "@feat/gameplay/utils/announce";

interface GameAudioOptions {
  /** False while another view supplies the stadium music. */
  enabled?: boolean;
  /** The team the user manages is behind, so its end is nothing to celebrate. */
  userLost?: boolean;
}

/**
 * Plays audio for special game moments: 7th inning stretch and victory fanfare.
 * No longer manages pause state — the scheduler handles that internally.
 */
export const useGameAudio = (
  inning: number,
  atBat: number,
  gameOver: boolean,
  dispatchLog: (action: LogAction) => void,
  { enabled = true, userLost = false }: GameAudioOptions = {},
): void => {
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
        if (enabled) play7thInningStretch();
      }
    }
  }, [inning, atBat, log, enabled]);

  const prevGameOverRef = React.useRef(gameOver);
  React.useEffect(() => {
    if (!prevGameOverRef.current && gameOver && enabled && !userLost) {
      playVictoryFanfare();
    }
    prevGameOverRef.current = gameOver;
  }, [gameOver, enabled, userLost]);
};
