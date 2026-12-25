import * as React from "react";

import type { GameView } from "@blipit/broadcast/components/ViewSwitcher";
import { sendEvent } from "@shared/utils/analytics";

import { reportDecisions } from "./managerDecisions";

const onOff = (on: boolean): "on" | "off" => (on ? "on" : "off");

const engineName = (isNewEngine: boolean): "new" | "classic" => (isNewEngine ? "new" : "classic");

interface Started {
  managed: boolean;
  view: GameView;
  isNewEngine: boolean;
}

/** A new game was set up and began. Continuing a saved one is not a start. */
export const reportGameStarted = ({ managed, view, isNewEngine }: Started): void =>
  sendEvent("game_started", { manager: onOff(managed), view, engine: engineName(isNewEngine) });

interface Options {
  /** A game is on, not an empty field before one is chosen. */
  gameActive: boolean;
  gameOver: boolean;
  /** The save was loaded after its last out, so nobody finished it just now. */
  wasAlreadyFinalOnLoad: boolean;
  managed: boolean;
  /** What is showing: the usual page or 3D. */
  view: GameView;
  isNewEngine: boolean;
  /** It began earlier and was opened again: from a save, or after the page was reloaded. */
  continued: boolean;
}

/** Reports a game that is played to its end here, whether it began here or in a save. */
export const useGameFinishedReport = (options: Options): void => {
  const { gameActive, gameOver, wasAlreadyFinalOnLoad, managed, view, isNewEngine, continued } =
    options;
  const underway = React.useRef(false);
  React.useEffect(() => {
    if (gameOver && underway.current && !wasAlreadyFinalOnLoad)
      sendEvent("game_finished", {
        manager: onOff(managed),
        view,
        engine: engineName(isNewEngine),
        continued: continued ? "yes" : "no",
      });
    if (gameOver) reportDecisions();
    underway.current = gameActive && !gameOver;
  }, [gameActive, gameOver, wasAlreadyFinalOnLoad, managed, view, isNewEngine, continued]);
  // The game was left for another page.
  React.useEffect(() => reportDecisions, []);
};
