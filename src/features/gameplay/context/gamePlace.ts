import * as React from "react";

import type { SaveRecord } from "@storage/types";

/** What the page around a game decides for the buttons inside it. */
export interface GamePlace {
  /** Where leaving the game leads. The page does the navigating; this picks the words. */
  leadsTo: "home" | "schedule";
  /**
   * Opens a loaded save on another page. Without it the save replaces the game on screen, which
   * a page that belongs to one particular game can't allow.
   */
  openSave?: (save: SaveRecord) => void;
}

const GamePlaceContext = React.createContext<GamePlace>({ leadsTo: "home" });

export const GamePlaceProvider = GamePlaceContext.Provider;

export const useGamePlace = (): GamePlace => React.useContext(GamePlaceContext);
