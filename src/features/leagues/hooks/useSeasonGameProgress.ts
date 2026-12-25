import * as React from "react";

import { useGameContext } from "@feat/gameplay/context/index";
import { useIsNewEngineGame } from "@feat/gameplay/context/newEngine";
import {
  dropClosedSeasonGames,
  writeSeasonGameProgress,
} from "@feat/leagues/storage/seasonGameProgress";
import { keepGameWhenAsked } from "@shared/utils/keepGame";
import { appLog } from "@shared/utils/logger";
import { getRngState } from "@shared/utils/rng";
import { currentSeedStr } from "@shared/utils/saves";

import type { GameSaveSetup } from "@storage/types";

/**
 * Keeps the season game being played, so that it continues after a reload or after leaving
 * the game page. Written at each half-inning and whenever the page may be going away, but not
 * after the final out: useSeasonGameSync drops it once the result is stored, so a failure in
 * between can still be played out. Does nothing for other games.
 *
 * @param sessionKey - Changes whenever a new game starts, so its first half is kept too.
 */
export const useSeasonGameProgress = (
  seasonGameIdRef: React.MutableRefObject<string | undefined>,
  setup: Omit<GameSaveSetup, "seasonGameId" | "homeTeam" | "awayTeam">,
  sessionKey: number,
): void => {
  const { dispatch: _d, dispatchLog: _dl, log: _l, ...gameState } = useGameContext();
  const { inning, atBat } = gameState;

  // Those games are kept by useNewGameKeeper.
  const isNewEngineGame = useIsNewEngineGame();

  const latestRef = React.useRef({ gameState, setup, isNewEngineGame });
  latestRef.current = { gameState, setup, isNewEngineGame };

  /** @returns False when there was a game to keep and it could not be. */
  const write = React.useCallback((): boolean | void => {
    const seasonGameId = seasonGameIdRef.current;
    const { gameState: state, setup: latestSetup, isNewEngineGame: isNew } = latestRef.current;
    if (isNew) return;
    // While a kept game opens, the state is still the empty one from before it. Writing that would
    // send the game back to its first pitch.
    if (!seasonGameId || state.gameInstanceId !== seasonGameId || state.gameOver) return;
    return writeSeasonGameProgress({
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

  // Makes room, because browsers allow only a few megabytes for everything kept this way.
  React.useEffect(() => {
    if (!seasonGameIdRef.current) return;
    dropClosedSeasonGames().catch((err: unknown) => {
      appLog.warn("[useSeasonGameProgress] could not tidy up kept games:", err);
    });
  }, [seasonGameIdRef, sessionKey]);

  React.useEffect(() => {
    const writeIfHidden = () => {
      if (document.visibilityState === "hidden") write();
    };
    window.addEventListener("pagehide", write);
    const stopKeeping = keepGameWhenAsked(write);
    document.addEventListener("visibilitychange", writeIfHidden);
    return () => {
      window.removeEventListener("pagehide", write);
      stopKeeping();
      document.removeEventListener("visibilitychange", writeIfHidden);
      write();
    };
  }, [write]);
};
