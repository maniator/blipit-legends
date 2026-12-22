import * as React from "react";

import Game from "@feat/gameplay/components/Game";
import GamePageWrapper from "@feat/gameplay/components/GamePageWrapper";
import { lastLeagueGameId } from "@feat/leagues/storage/keptLeagueGame";
import { leagueGamePath } from "@shared/utils/gamePath";
import { Navigate, useLocation, useNavigate, useOutletContext } from "react-router";

import type {
  AppShellOutletContext,
  ExhibitionGameSetup,
  GameLocationState,
  SaveRecord,
} from "@storage/types";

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
  const [leagueGameId] = React.useState(() => (gameState ? null : lastLeagueGameId()));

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

  return (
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
  );
};

export default GamePage;
