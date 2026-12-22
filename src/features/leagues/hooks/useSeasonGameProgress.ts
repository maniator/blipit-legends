import * as React from "react";

import { useGameContext } from "@feat/gameplay/context/index";
import {
  clearSeasonGameProgress,
  writeSeasonGameProgress,
} from "@feat/leagues/storage/seasonGameProgress";
import { getRngState } from "@shared/utils/rng";
import { currentSeedStr } from "@shared/utils/saves";

import type { GameSaveSetup } from "@storage/types";

/**
 * Keeps the season game being played, so that it continues after a reload or after leaving
 * the game page. Written at each half-inning and whenever the page may be going away, and
 * dropped at the final out. Does nothing for other games.
 *
 * @param sessionKey - Changes whenever a new game starts, so its first half is kept too.
 */
export const useSeasonGameProgress = (
  seasonGameIdRef: React.MutableRefObject<string | undefined>,
  setup: Omit<GameSaveSetup, "seasonGameId" | "homeTeam" | "awayTeam">,
  sessionKey: number,
): void => {
  const { dispatch: _d, dispatchLog: _dl, log: _l, ...gameState } = useGameContext();
  const { inning, atBat, gameOver } = gameState;

  const latestRef = React.useRef({ gameState, setup });
  latestRef.current = { gameState, setup };

  const write = React.useCallback(() => {
    const seasonGameId = seasonGameIdRef.current;
    const { gameState: state, setup: latestSetup } = latestRef.current;
    if (!seasonGameId || state.gameOver) return;
    writeSeasonGameProgress({
      seed: currentSeedStr(),
      setup: {
        ...latestSetup,
        awayTeam: state.teams[0],
        homeTeam: state.teams[1],
        seasonGameId,
      },
      stateSnapshot: { state, rngState: getRngState() },
    });
  }, [seasonGameIdRef]);

  React.useEffect(() => {
    write();
  }, [write, inning, atBat, sessionKey]);

  React.useEffect(() => {
    if (gameOver && seasonGameIdRef.current) clearSeasonGameProgress();
  }, [gameOver, seasonGameIdRef]);

  React.useEffect(() => {
    const writeIfHidden = () => {
      if (document.visibilityState === "hidden") write();
    };
    window.addEventListener("pagehide", write);
    document.addEventListener("visibilitychange", writeIfHidden);
    return () => {
      window.removeEventListener("pagehide", write);
      document.removeEventListener("visibilitychange", writeIfHidden);
      write();
    };
  }, [write]);
};
