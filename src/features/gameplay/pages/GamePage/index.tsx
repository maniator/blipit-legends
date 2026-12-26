import * as React from "react";

import AppLoadingFallback from "@feat/gameplay/components/AppLoadingFallback";
import Game from "@feat/gameplay/components/Game";
import GameNote from "@feat/gameplay/components/GameNote";
import GamePageWrapper from "@feat/gameplay/components/GamePageWrapper";
import type { GamePlace } from "@feat/gameplay/context/gamePlace";
import { GamePlaceProvider } from "@feat/gameplay/context/gamePlace";
import { useTellNoGame } from "@feat/gameplay/hooks/useTellGameMoment";
import { continueLeagueGameFromSave, lastLeagueGameId } from "@feat/leagues/storage/keptLeagueGame";
import { leagueGameIdOfSave } from "@feat/leagues/utils/leagueSave";
import { ActionBtn } from "@feat/saves/components/SaveSlotList/styles";
import { leagueGamePath } from "@shared/utils/gamePath";
import { appLog } from "@shared/utils/logger";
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
  const navigateRef = React.useRef(navigate);
  navigateRef.current = navigate;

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
  // A save of a league game goes on at that game's page, unless the game can't be played any more.
  const [isLookingUp, setIsLookingUp] = React.useState(
    () => pendingLoadRef.current !== null && leagueGameIdOfSave(pendingLoadRef.current) !== null,
  );
  const [retry, setRetry] = React.useState<(() => void) | null>(null);
  const lookupRef = React.useRef<AbortController | null>(null);

  const openSave = React.useCallback(
    (save: SaveRecord, loadHere: () => void, onDeclined: () => void) => {
      // A newer choice replaces one that is still being looked up.
      lookupRef.current?.abort();
      setRetry(null);
      if (leagueGameIdOfSave(save) === null) {
        loadHere();
        return;
      }
      const { signal } = (lookupRef.current = new AbortController());
      continueLeagueGameFromSave(save, signal).then(
        (found) => {
          if (signal.aborted) return;
          if (found.status === "continued") setLeagueGameId(found.seasonGameId);
          else if (found.status === "declined") onDeclined();
          else loadHere();
        },
        (err: unknown) => {
          if (signal.aborted) return;
          appLog.error("[GamePage] could not open the save of a league game:", err);
          setRetry(() => () => openSaveRef.current(save, loadHere, onDeclined));
        },
      );
    },
    [],
  );
  const openSaveRef = React.useRef(openSave);

  React.useEffect(() => {
    if (isLookingUp && pendingLoadRef.current) {
      const goBack = () => navigateRef.current(-1);
      openSaveRef.current(pendingLoadRef.current, () => setIsLookingUp(false), goBack);
    }
    return () => lookupRef.current?.abort();
  }, [isLookingUp]);

  useTellNoGame(isLookingUp && retry !== null);

  const place = React.useMemo<GamePlace>(
    () => ({
      leadsTo: "home",
      openSave: (save, loadHere) => openSaveRef.current(save, loadHere, () => {}),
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

  const failure = retry && (
    <GameNote
      variant="warn"
      title="This save couldn't be opened"
      action={
        <ActionBtn type="button" onClick={retry}>
          Try again
        </ActionBtn>
      }
    >
      It belongs to a league game, and that game couldn&apos;t be reached. The save is unchanged.
    </GameNote>
  );

  if (isLookingUp) return failure || <AppLoadingFallback label="Loading game…" />;

  return (
    <GamePlaceProvider value={place}>
      {failure}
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
