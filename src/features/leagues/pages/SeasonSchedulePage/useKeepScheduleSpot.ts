import * as React from "react";

import { useLocation } from "react-router";

interface OpenedRow {
  gameId: string;
  /** Distance from the top of the screen when it was tapped. */
  top: number;
}

/** The row opened last from each visit to the schedule. Going back returns to the same visit. */
const openedRows = new Map<string, OpenedRow>();

const rowId = (gameId: string) => `schedule-game-${gameId}`;

/**
 * Brings the schedule back to where it was when a game was opened from it. The game's row is put
 * back where it was on the screen, so it also works after turning the phone.
 *
 * @param shownGames How many games the schedule shows now, 0 while it loads.
 */
export const useKeepScheduleSpot = (shownGames: number) => {
  const { key } = useLocation();
  const pageRef = React.useRef<HTMLDivElement>(null);

  React.useLayoutEffect(() => {
    const opened = openedRows.get(key);
    const row = opened && document.getElementById(rowId(opened.gameId));
    // The games can arrive after the first render, so the row may not be there yet.
    if (!row) return;
    openedRows.delete(key);
    const distance = () => row.getBoundingClientRect().top - opened.top;
    // On phones the page itself scrolls, on wider screens the window does.
    pageRef.current?.scrollBy(0, distance());
    window.scrollBy(0, distance());
  }, [shownGames, key]);

  const rememberSpot = (gameId: string) => {
    const row = document.getElementById(rowId(gameId));
    if (row) openedRows.set(key, { gameId, top: row.getBoundingClientRect().top });
  };

  return { pageRef, rowId, rememberSpot };
};
