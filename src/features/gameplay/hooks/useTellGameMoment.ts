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
  const [seen, setSeen] = React.useState({ half, session, start: pitchKey, breakAt: -1 });
  if (seen.half !== half || seen.session !== session) {
    // A game that is opened in the middle of a half-inning is not at a break, and neither is one
    // that went back to an earlier save of its own.
    const played = seen.session === session && pitchKey > seen.start;
    setSeen({ half, session, start: pitchKey, breakAt: played ? pitchKey : -1 });
  }

  let moment: GameMoment = pitchKey === seen.breakAt ? "break" : "play";
  if (pendingDecision) moment = "decision";
  if (gameOver) moment = "over";
  if (game !== "playing") moment = game;

  // Layout effects, so that nothing shows for a moment as the game opens.
  React.useLayoutEffect(() => setGameMoment(moment), [moment]);
  React.useLayoutEffect(() => () => setGameMoment(null), []);
};

/** For a game page that has no game to show, so that nothing waits for one. */
export const useTellNoGame = (noGame = true): void => {
  React.useLayoutEffect(() => {
    if (!noGame) return;
    setGameMoment("none");
    return () => setGameMoment(null);
  }, [noGame]);
};
