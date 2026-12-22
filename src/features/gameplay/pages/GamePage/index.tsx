import * as React from "react";

import AppLoadingFallback from "@feat/gameplay/components/AppLoadingFallback";
import Game from "@feat/gameplay/components/Game";
import GamePageWrapper from "@feat/gameplay/components/GamePageWrapper";
import type { GamePlace } from "@feat/gameplay/context/gamePlace";
import { GamePlaceProvider } from "@feat/gameplay/context/gamePlace";
import {
  continueLeagueGameFromSave,
  lastLeagueGameId,
  leagueGameIdOfSave,
} from "@feat/leagues/storage/keptLeagueGame";
import StatusBanner from "@shared/components/StatusBanner";
import { leagueGamePath } from "@shared/utils/gamePath";
import { appLog } from "@shared/utils/logger";
import { Navigate, useLocation, useNavigate, useOutletContext } from "react-router";

import type {
  AppShellOutletContext,
  ExhibitionGameSetup,
  GameLocationState,
  SaveRecord,
} from "@storage/types";

/** Finds out whether a save goes on as a league game, which has its own page. */
const findLeagueGame = (save: SaveRecord): Promise<string | null> =>
  continueLeagueGameFromSave(save).catch((err: unknown) => {
    appLog.error("[GamePage] could not look up the league game of a save:", err);
    return null;
  });

const GamePage: React.FunctionComponent = () => {
  const ctx = useOutletContext<AppShellOutletContext>();
  const location = useLocation();
  const navigate = useNavigate();

  // Capture one-shot state from navigation on first render only.
  const gameState = location.state as GameLocationState;
  const pendingSetupRef = React.useRef<ExhibitionGameSetup | null>(
    gameState?.pendingGameSetup ?? null,
  );
  const pendingLoadRef = React.useRef<SaveRecord | null>(gameState?.pendingLoadSave ?? null);

  // With nothing new to play, the last game continues, and a league game has its own page.
  const [leagueGameId, setLeagueGameId] = React.useState(() =>
    gameState ? null : lastLeagueGameId(),
  );
  const [isLookingUp, setIsLookingUp] = React.useState(
    () => pendingLoadRef.current !== null && leagueGameIdOfSave(pendingLoadRef.current) !== null,
  );
  // On while the game on screen comes from a league game that can't be played any more.
  const [isLeagueCopy, setIsLeagueCopy] = React.useState(false);

  React.useEffect(() => {
    if (!isLookingUp || !pendingLoadRef.current) return;
    let cancelled = false;
    void findLeagueGame(pendingLoadRef.current).then((id) => {
      if (cancelled) return;
      setLeagueGameId(id);
      setIsLeagueCopy(id === null);
      setIsLookingUp(false);
    });
    return () => {
      cancelled = true;
    };
  }, [isLookingUp]);

  const place = React.useMemo<GamePlace>(
    () => ({
      leadsTo: "home",
      openSave: (save, loadHere) => {
        if (leagueGameIdOfSave(save) === null) {
          setIsLeagueCopy(false);
          loadHere();
          return;
        }
        void findLeagueGame(save).then((id) => {
          setIsLeagueCopy(id === null);
          if (id === null) loadHere();
          else setLeagueGameId(id);
        });
      },
    }),
    [],
  );

  // Guard prevents re-clearing on subsequent renders if location.state changes.
  const hasClearedStateRef = React.useRef(false);

  // Clear location state after capturing so browser back/forward doesn't re-trigger.
  // hasClearedStateRef ensures this runs at most once regardless of re-renders.
  React.useEffect(() => {
    if (!hasClearedStateRef.current && location.state) {
      hasClearedStateRef.current = true;
      navigate("/game", { replace: true, state: null });
    }
  }, [location.state, navigate]);

  const handleConsumeSetup = React.useCallback(() => {
    pendingSetupRef.current = null;
  }, []);

  const handleConsumeLoad = React.useCallback(() => {
    pendingLoadRef.current = null;
  }, []);

  const handleNewGame = React.useCallback(() => {
    navigate("/exhibition/new");
  }, [navigate]);

  if (leagueGameId !== null) return <Navigate to={leagueGamePath(leagueGameId)} replace />;

  if (isLookingUp) return <AppLoadingFallback label="Loading game…" />;

  return (
    <GamePlaceProvider value={place}>
      {isLeagueCopy && (
        <StatusBanner variant="info" title="Copy of a league game">
          This league game can&apos;t be played for its season any more, so the result here
          won&apos;t count in the standings.
        </StatusBanner>
      )}
      <GamePageWrapper>
        {(onSavingStateChange) => (
          <Game
            onBackToHome={ctx.onBackToHome}
            onNewGame={handleNewGame}
            onGameSessionStarted={ctx.onGameSessionStarted}
            pendingGameSetup={pendingSetupRef.current}
            onConsumeGameSetup={handleConsumeSetup}
            pendingLoadSave={pendingLoadRef.current}
            onConsumePendingLoad={handleConsumeLoad}
            onSavingStateChange={onSavingStateChange}
            onGameOver={ctx.onGameOver}
          />
        )}
      </GamePageWrapper>
    </GamePlaceProvider>
  );
};

export default GamePage;
