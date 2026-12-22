import * as React from "react";

import { useGameContext } from "@feat/gameplay/context/index";
import { type GameMoment, setGameMoment } from "@shared/utils/gameMoment";

/**
 * Tells the app around the game what is going on in it. Below the presentation provider this goes
 * by what is on screen, so in 3D a break begins when the last out has been shown.
 */
export const useTellGameMoment = (game: "opening" | "playing" | "none"): void => {
  const { inning, atBat, pitchKey, gameOver, pendingDecision, gameInstanceId } = useGameContext();
  const half = `${inning}:${atBat}`;
  const session = `${game}:${gameInstanceId}`;
  const [seen, setSeen] = React.useState({ half, session, breakAt: -1 });
  if (seen.half !== half || seen.session !== session) {
    // A game that is opened or loaded in the middle of a half-inning is not at a break.
    setSeen({ half, session, breakAt: seen.session === session ? pitchKey : -1 });
  }

  let moment: GameMoment = pitchKey === seen.breakAt ? "break" : "play";
  if (pendingDecision) moment = "decision";
  if (gameOver) moment = "over";
  if (game !== "playing") moment = game;

  // Layout effects, so that nothing shows for a moment as the game opens.
  React.useLayoutEffect(() => setGameMoment(moment), [moment]);
  React.useLayoutEffect(() => () => setGameMoment(null), []);
};
