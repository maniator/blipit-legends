import * as React from "react";

import { useOutOfView } from "@feat/gameplay/hooks/useAway";
import { sendEvent } from "@shared/utils/analytics";

/** The slowest pitch, its announcement and a change of sides together take far less. */
export const STUCK_AFTER_MS = 60_000;
const CHECK_MS = 5_000;

/**
 * Reports a Classic game that stopped by itself, once per place where it stops. 3D has its own
 * report, `broadcast_stuck`.
 *
 * @param playing Nobody paused the game, it isn't over, and no question waits for the manager.
 * @param pitchKey Changes with every pitch.
 */
export const useGameStuckReport = (playing: boolean, pitchKey: number | undefined): void => {
  const watched = !useOutOfView() && playing;
  const reported = React.useRef<number | null | undefined>(null);
  React.useEffect(() => {
    if (!watched || reported.current === pitchKey) return;
    let waited = 0;
    let checkedAt = performance.now();
    const timer = window.setInterval(() => {
      // A computer that slept, or a page that stood still, wasn't waiting for a pitch.
      const late = performance.now() - checkedAt > 2 * CHECK_MS;
      checkedAt = performance.now();
      waited = late ? 0 : waited + CHECK_MS;
      if (waited < STUCK_AFTER_MS) return;
      window.clearInterval(timer);
      reported.current = pitchKey;
      sendEvent("game_stuck");
    }, CHECK_MS);
    return () => window.clearInterval(timer);
  }, [watched, pitchKey]);
};
