import * as React from "react";

import { resolveCustomIdsInString } from "@feat/customTeams/adapters/customTeamAdapter";
import { hasEngineGames } from "@feat/engineGames/storage/engineSaves";
import type { GameAction } from "@feat/gameplay/context/index";
import { GameProviderWrapper } from "@feat/gameplay/context/index";
import type { NewEngine } from "@feat/gameplay/context/newEngine";
import { isNewEngineOn } from "@feat/gameplay/engineAdapter/switch";
import { cancelAnnouncements } from "@feat/gameplay/utils/announce";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";
import { appLog } from "@shared/utils/logger";
import { RxDatabaseProvider } from "rxdb/plugins/react";

import type { BallgameDb } from "@storage/db";
import { getDb } from "@storage/db";
import type { ExhibitionGameSetup } from "@storage/types";
import type { SaveRecord } from "@storage/types";

import GameInner from "./GameInner";
import { LoadingScreen } from "./styles";

type Props = {
  onBackToHome?: () => void;
  /** Called when the in-game New Game button is clicked; navigates to /exhibition/new. */
  onNewGame?: () => void;
  /** Called the first time a real game session starts or a save is loaded. */
  onGameSessionStarted?: () => void;
  /** Setup from /exhibition/new; consumed by GameInner to auto-start a game. */
  pendingGameSetup?: ExhibitionGameSetup | null;
  /** Called after pendingGameSetup is consumed so GamePage can clear it. */
  onConsumeGameSetup?: () => void;
  /** Save loaded from /saves page; consumed by GameInner to restore game state. */
  pendingLoadSave?: SaveRecord | null;
  /** Called after pendingLoadSave is consumed so GamePage can clear it. */
  onConsumePendingLoad?: () => void;
  /** Called when the career stats commit state changes (saving/done). */
  onSavingStateChange?: (saving: boolean) => void;
  /** Called when the game reaches FINAL so AppShell can clear hasActiveSession. */
  onGameOver?: () => void;
};

const Game: React.FunctionComponent<Props> = ({
  onBackToHome,
  onNewGame,
  onGameSessionStarted,
  pendingGameSetup,
  onConsumeGameSetup,
  pendingLoadSave,
  onConsumePendingLoad,
  onSavingStateChange,
  onGameOver,
}) => {
  const actionBufferRef = React.useRef<GameAction[]>([]);
  const [db, setDb] = React.useState<BallgameDb | null>(null);

  // The new engine is only downloaded where it is switched on, or has saved games. Undefined
  // until that is known and done.
  const [newEngine, setNewEngine] = React.useState<NewEngine | null | undefined>(undefined);
  React.useEffect(() => {
    if (!db) return;
    Promise.resolve(isNewEngineOn() || hasEngineGames(db))
      .then((isNeeded) => (isNeeded ? import("@feat/gameplay/engineAdapter") : null))
      .then((loaded) => setNewEngine(loaded?.newEngine ?? null))
      .catch((err: unknown) => {
        appLog.error("The new engine could not be loaded, so today's engine plays:", err);
        setNewEngine(null);
      });
  }, [db]);

  // Cancel any in-flight TTS when the game page unmounts (e.g. user navigates away).
  React.useEffect(() => {
    return () => {
      cancelAnnouncements();
    };
  }, []);

  // Load custom teams to build the per-call TTS preprocessor that resolves
  // `ct_*` fragments to human-readable names before speech.
  const { teams: customTeams } = useCustomTeams();
  const announcePreprocessor = React.useCallback(
    (msg: string) => resolveCustomIdsInString(msg, customTeams),
    [customTeams],
  );

  React.useEffect(() => {
    getDb()
      .then(setDb)
      .catch((err: unknown) => appLog.error("DB init failed:", err));
  }, []);

  const onDispatch = React.useCallback((action: GameAction) => {
    actionBufferRef.current.push(action);
  }, []);

  if (!db || newEngine === undefined) return <LoadingScreen>Loading game…</LoadingScreen>;

  return (
    <RxDatabaseProvider
      // BallgameDb is a typed RxDatabase subtype that is structurally compatible
      // with RxDatabaseProvider's expected database prop at runtime. The cast is
      // necessary because RxDB's React types use opaque generics that don't
      // align with our concrete BallgameDb type without explicit coercion.
      database={db as unknown as Parameters<typeof RxDatabaseProvider>[0]["database"]}
    >
      <GameProviderWrapper
        onDispatch={onDispatch}
        announcePreprocessor={announcePreprocessor}
        newEngine={newEngine}
      >
        <GameInner
          actionBufferRef={actionBufferRef}
          onBackToHome={onBackToHome}
          onNewGame={onNewGame}
          onGameSessionStarted={onGameSessionStarted}
          pendingGameSetup={pendingGameSetup}
          onConsumeGameSetup={onConsumeGameSetup}
          pendingLoadSave={pendingLoadSave}
          onConsumePendingLoad={onConsumePendingLoad}
          onSavingStateChange={onSavingStateChange}
          onGameOver={onGameOver}
        />
      </GameProviderWrapper>
    </RxDatabaseProvider>
  );
};

export default Game;
