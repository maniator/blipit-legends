import * as React from "react";

import { sendEvent } from "@shared/utils/analytics";

const onOff = (on: boolean): "on" | "off" => (on ? "on" : "off");

/** A new game was set up and began. Continuing a saved one is not a start. */
export const reportGameStarted = (managed: boolean): void =>
  sendEvent("game_started", { manager: onOff(managed) });

interface Options {
  /** A game is on, not an empty field before one is chosen. */
  gameActive: boolean;
  gameOver: boolean;
  /** The save was loaded after its last out, so nobody finished it just now. */
  wasAlreadyFinalOnLoad: boolean;
  managed: boolean;
}

/** Reports a game that is played to its end here, whether it began here or in a save. */
export const useGameFinishedReport = (options: Options): void => {
  const { gameActive, gameOver, wasAlreadyFinalOnLoad, managed } = options;
  const underway = React.useRef(false);
  React.useEffect(() => {
    if (gameOver && underway.current && !wasAlreadyFinalOnLoad)
      sendEvent("game_finished", { manager: onOff(managed) });
    underway.current = gameActive && !gameOver;
  }, [gameActive, gameOver, wasAlreadyFinalOnLoad, managed]);
};
