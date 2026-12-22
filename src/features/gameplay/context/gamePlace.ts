import * as React from "react";

import type { SaveRecord } from "@storage/types";

/** What the page around a game decides for the buttons inside it. */
export interface GamePlace {
  /** Where leaving the game leads. The page does the navigating; this picks the words. */
  leadsTo: "home" | "schedule";
  /**
   * Opens a save that the player picked, on another page or with `loadHere`, which replaces the
   * game on screen. Without it every save is loaded here.
   */
  openSave?: (save: SaveRecord, loadHere: () => void) => void;
}

const GamePlaceContext = React.createContext<GamePlace>({ leadsTo: "home" });

export const GamePlaceProvider = GamePlaceContext.Provider;

export const useGamePlace = (): GamePlace => React.useContext(GamePlaceContext);
