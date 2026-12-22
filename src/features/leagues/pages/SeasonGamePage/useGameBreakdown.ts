import * as React from "react";

import { type GameBreakdown, loadGameBreakdown } from "@feat/leagues/storage/gameBreakdown";
import { appLog } from "@shared/utils/logger";

import { getDb } from "@storage/db";

export type LoadedBreakdown =
  | { status: "loading" }
  | { status: "failed" }
  | { status: "not-found" }
  | { status: "ready"; breakdown: GameBreakdown };

/** Reads a finished game once: its records don't change any more. */
export const useGameBreakdown = (seasonGameId: string): LoadedBreakdown => {
  const [loaded, setLoaded] = React.useState<LoadedBreakdown>({ status: "loading" });

  React.useEffect(() => {
    let isCurrent = true;
    const show = (next: LoadedBreakdown) => {
      if (isCurrent) setLoaded(next);
    };
    show({ status: "loading" });
    getDb()
      .then((db) => loadGameBreakdown(db, seasonGameId))
      .then((breakdown) =>
        show(breakdown ? { status: "ready", breakdown } : { status: "not-found" }),
      )
      .catch((err: unknown) => {
        appLog.error("[SeasonGamePage] could not read the game:", err);
        show({ status: "failed" });
      });
    return () => {
      isCurrent = false;
    };
  }, [seasonGameId]);

  return loaded;
};
