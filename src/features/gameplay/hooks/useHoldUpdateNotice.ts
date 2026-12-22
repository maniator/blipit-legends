import * as React from "react";

import { useGameContext } from "@feat/gameplay/context/index";
import { holdUpdateNotice } from "@shared/utils/updateNotice";

/**
 * Keeps the notice of a new version away while a game opens and while a half-inning is being
 * played. It may come up at the next break or after the final out. Below the presentation
 * provider this goes by what is on screen, so in 3D it waits until the last out has been shown.
 */
export const useHoldUpdateNotice = (game: "opening" | "playing" | "none"): void => {
  const { inning, atBat, pitchKey, gameOver } = useGameContext();
  const half = `${inning}:${atBat}`;
  const [seen, setSeen] = React.useState({ half, game, breakAt: -1 });
  if (seen.half !== half || seen.game !== game) {
    // A game that continues in the middle of a half-inning is not at a break.
    const halfEnded = game === "playing" && seen.game === "playing";
    setSeen({ half, game, breakAt: halfEnded ? pitchKey : -1 });
  }

  const midHalf = game === "playing" && !gameOver && pitchKey !== seen.breakAt;
  const held = game === "opening" || midHalf;
  // A layout effect, so that the notice doesn't show for a moment as the game opens.
  React.useLayoutEffect(() => (held ? holdUpdateNotice() : undefined), [held]);
};
