import * as React from "react";

import type { GameInWaiting } from "@feat/gameplay/utils/gameToResume";
import { appLog } from "@shared/utils/logger";

/** Which game Resume would go on with, once that is known. Nothing while there is none. */
export const useGameInWaiting = (hasGame: boolean): GameInWaiting | null => {
  const [game, setGame] = React.useState<GameInWaiting | null>(null);
  React.useEffect(() => {
    if (!hasGame) return;
    let cancelled = false;
    // Loaded on its own, because the app's first download has no use for it.
    import("@feat/gameplay/utils/gameToResume")
      .then(({ findGameToResume }) => findGameToResume())
      .then((found) => {
        if (!cancelled) setGame(found);
      })
      // The button works without its second line.
      .catch((err: unknown) => appLog.warn("[home] could not look up the game to resume:", err));
    return () => {
      cancelled = true;
    };
  }, [hasGame]);
  return hasGame ? game : null;
};
