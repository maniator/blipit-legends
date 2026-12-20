import * as React from "react";

import { useGameHistorySync } from "@feat/careerStats/hooks/useGameHistorySync";
import { resolveRestoreLabels } from "@feat/customTeams/adapters/customTeamAdapter";
import { BroadcastPacer } from "@feat/gameplay/broadcast/model/pacing";
import FieldView from "@feat/gameplay/broadcast/ui/FieldView";
import type { PlaybackState, ViewMode } from "@feat/gameplay/broadcast/ui/preferences";
import { useFieldViewMode } from "@feat/gameplay/broadcast/ui/useFieldViewMode";
import Announcements from "@feat/gameplay/components/Announcements";
import GameControls from "@feat/gameplay/components/GameControls";
import { SPEED_NORMAL } from "@feat/gameplay/components/GameControls/constants";
import {
  managerSetupForRestore,
  VALID_STRATEGIES,
} from "@feat/gameplay/components/GameControls/managerSettings";
import HitLog from "@feat/gameplay/components/HitLog";
import LineScore from "@feat/gameplay/components/LineScore";
import PlayerStatsPanel from "@feat/gameplay/components/PlayerStatsPanel";
import TeamTabBar from "@feat/gameplay/components/TeamTabBar";
import type { State } from "@feat/gameplay/context/gameStateTypes";
import { useGameContext } from "@feat/gameplay/context/index";
import type { ManagerDecisionValues } from "@feat/gameplay/context/managerDecisionValues";
import {
  getDefaultDecisionValues,
  sanitizeManagerDecisionValues,
  STEAL_PCT_MIN,
} from "@feat/gameplay/context/managerDecisionValues";
import { ManagerSession, useManagerSession } from "@feat/gameplay/hooks/useManagerSession";
import { useManagerSettings } from "@feat/gameplay/hooks/useManagerSettings";
import { useSeasonGameSync } from "@feat/leagues/hooks/useSeasonGameSync";
import { rememberSlot, resumeSlot } from "@feat/saves/hooks/resumeSlot";
import { type BufferedGameAction, useRxdbGameSync } from "@feat/saves/hooks/useRxdbGameSync";
import { useSaveStore } from "@feat/saves/hooks/useSaveStore";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";
import { appLog } from "@shared/utils/logger";
import { getSeed, reinitSeed, restoreRng, restoreSeed } from "@shared/utils/rng";
import { currentSeedStr } from "@shared/utils/saves";

import type { ExhibitionGameSetup } from "@storage/types";
import type { PlayerOverrides } from "@storage/types";
import type { GameSaveSetup, SaveRecord, StateSnapshot } from "@storage/types";

import { FieldPanel, GameBody, GameDiv, LogPanel, StealClampNotice } from "./styles";

/**
 * Module-level flag: set to `true` the first time the steal-clamp toast fires
 * so it never shows more than once per browser session.  Cleared only on a
 * full page reload (i.e. module re-evaluation).
 *
 * **Assumption:** only one `GameInner` instance exists in the React tree at a
 * time (enforced by the app's single-game routing model).  In tests, use
 * `vi.resetModules()` if you need to reset this flag between test cases.
 */
let _stealClampToastShown = false;

/**
 * Returns true when any steal-percentage field in `dv` is below STEAL_PCT_MIN
 * and would therefore be silently clamped by `sanitizeManagerDecisionValues`.
 */
const wouldClampStealThreshold = (
  dv: Partial<ManagerDecisionValues> | null | undefined,
): boolean => {
  if (!dv) return false;
  return (
    (Number.isFinite(dv.stealMinOfferPct) && (dv.stealMinOfferPct as number) < STEAL_PCT_MIN) ||
    (Number.isFinite(dv.aiStealThreshold) && (dv.aiStealThreshold as number) < STEAL_PCT_MIN)
  );
};

/**
 * Shows the steal-threshold clamp notice once per session when a save's
 * `decisionValues` contains a steal threshold that will be clamped. The
 * module-level flag prevents repeat toasts when the user loads multiple saves.
 */
const maybeShowStealClampToast = (
  dv: Partial<ManagerDecisionValues> | null | undefined,
  showToast: (show: boolean) => void,
) => {
  if (wouldClampStealThreshold(dv) && !_stealClampToastShown) {
    _stealClampToastShown = true;
    showToast(true);
  }
};

interface Props {
  /** Shared buffer populated by GameProviderWrapper's onDispatch callback. */
  actionBufferRef?: React.MutableRefObject<BufferedGameAction[]>;
  /** Routes back to the Home screen in AppShell. */
  onBackToHome?: () => void;
  /** Called when the in-game New Game button is clicked; navigates to /exhibition/new. */
  onNewGame?: () => void;
  /** Called the first time a real game session starts or a save is loaded. */
  onGameSessionStarted?: () => void;
  /** Setup from /exhibition/new; auto-starts a game when it arrives. */
  pendingGameSetup?: ExhibitionGameSetup | null;
  /** Called after pendingGameSetup is consumed so GamePage can clear it. */
  onConsumeGameSetup?: () => void;
  /** Save loaded from /saves page; auto-restores game state when it arrives. */
  pendingLoadSave?: SaveRecord | null;
  /** Called after pendingLoadSave is consumed so GamePage can clear it. */
  onConsumePendingLoad?: () => void;
  /** Called when the isCommitting state changes (career stats being saved). */
  onSavingStateChange?: (saving: boolean) => void;
  /** Called when the game reaches FINAL so AppShell can clear hasActiveSession. */
  onGameOver?: () => void;
}

const GameInner: React.FunctionComponent<Props> = ({
  actionBufferRef: externalBufferRef,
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
  const game = useGameContext();
  const { dispatch, dispatchLog, teams, gameOver, pendingDecision } = game;
  const settings = useManagerSettings();
  const [managerMode, setManagerMode] = settings.mode;
  const [managedTeam, setManagedTeam] = settings.team;
  const [strategy, setStrategy] = settings.strategy;
  const [currentDecisionValues, setDecisionValues] = settings.decisions;

  // Custom team docs for resolving display names when restoring legacy saves.
  // Used directly in restore callbacks and effects; no ref needed since
  // resolveRestoreLabels returns existing labels unchanged for new saves.
  const { teams: customTeams, loading: customTeamsLoading } = useCustomTeams();

  const { mode: fieldViewMode, setMode: setFieldViewMode } = useFieldViewMode();
  const [presentation, setPresentation] = React.useState<{
    state: State;
    log?: readonly string[];
  } | null>(null);
  const setPresentedState = React.useCallback((state: State | null, log?: readonly string[]) => {
    setPresentation(state ? { state, log } : null);
  }, []);
  const presentedState = fieldViewMode === "broadcast" ? presentation?.state : undefined;
  const [broadcastPacer] = React.useState(() => new BroadcastPacer());
  const changeFieldMode = React.useCallback(
    (next: ViewMode) => {
      broadcastPacer.setReady(false);
      setPresentation(null);
      setFieldViewMode(next);
    },
    [broadcastPacer, setFieldViewMode],
  );
  const [gameKey, setGameKey] = React.useState(0);
  const [fullscreenControls, setFullscreenControls] = React.useState<HTMLDivElement | null>(null);
  const [managerHost, setManagerHost] = React.useState<HTMLDivElement | null>(null);
  const [playback, setPlayback] = React.useState<PlaybackState>({
    speed: SPEED_NORMAL,
    paused: false,
  });
  const [gameActive, setGameActive] = React.useState(false);
  const [muted, setMuted] = React.useState(false);
  const pauseRef = React.useRef<((paused: boolean) => void) | null>(null);
  const setPaused = React.useCallback((paused: boolean) => pauseRef.current?.(paused), []);
  const [managerModeAllowed, setManagerModeAllowed] = React.useState(true);
  const [activeTeam, setActiveTeam] = React.useState<0 | 1>(0);
  // One-time dismissible toast shown when a loaded save's steal threshold is clamped.
  const [showStealClampToast, setShowStealClampToast] = React.useState(false);

  // Fallback buffer when rendered without the Game wrapper (e.g. in tests).
  const localBufferRef = React.useRef<BufferedGameAction[]>([]);
  const actionBufferRef = externalBufferRef ?? localBufferRef;

  // Tracks the RxDB save ID for the current game session.
  const rxSaveIdRef = React.useRef<string | null>(null);
  const creation = React.useRef(0);

  // Tracks the season game ID for the current session (undefined for exhibition games).
  // Only a launch from the schedule owns a fixture. Exhibition saves (including
  // imported files) cannot inherit or confer permission to post a league result.
  const seasonGameIdRef = React.useRef<string | undefined>(undefined);

  // True when the currently-loaded save was already in FINAL state on load.
  // Prevents useGameHistorySync from re-committing stats for a completed game.
  const [wasAlreadyFinalOnLoad, setWasAlreadyFinalOnLoad] = React.useState(false);

  const managerControls = React.useMemo<StateSnapshot["managerControls"]>(
    () =>
      gameActive && managerModeAllowed
        ? {
            managerMode: managerMode === true,
            managedTeam: managedTeam === 1 ? 1 : 0,
            strategy: VALID_STRATEGIES.includes(strategy) ? strategy : "balanced",
            decisionValues: sanitizeManagerDecisionValues(currentDecisionValues ?? {}),
          }
        : undefined,
    [gameActive, managerModeAllowed, managerMode, managedTeam, strategy, currentDecisionValues],
  );
  // Turning off the controls hides a decision but does not consume or reset it.
  const session = useManagerSession(game, managerControls !== undefined, settings);
  const { restoreInput } = session;
  const attachCreatedSave = useRxdbGameSync(rxSaveIdRef, actionBufferRef, {
    wasAlreadyFinalOnLoad,
    managerControls,
    captureInput: session.captureInput,
  });
  const { isCommitting } = useGameHistorySync(rxSaveIdRef, wasAlreadyFinalOnLoad);
  useSeasonGameSync(seasonGameIdRef);

  React.useEffect(() => {
    onSavingStateChange?.(isCommitting);
  }, [isCommitting, onSavingStateChange]);

  // Notify AppShell once when the game transitions to FINAL.
  // gameOverFiredRef is reset when gameOver becomes false (i.e. when a new game
  // starts via dispatch({ type: "reset" }) or a restore_game to a non-final state),
  // so that the callback fires exactly once for each individual game played.
  const gameOverFiredRef = React.useRef(false);
  React.useEffect(() => {
    if (!gameOver) {
      gameOverFiredRef.current = false;
      return;
    }
    if (gameOverFiredRef.current) return;
    gameOverFiredRef.current = true;
    onGameOver?.();
  }, [gameOver, onGameOver]);

  // Reactive saves list — used for auto-resume detection on initial load.
  const { saves, createSave } = useSaveStore();

  // Set rxAutoSave once when the first seed-matched save appears in the reactive list.
  // Skip auto-restore when navigating via "Load Saved Game" — the user explicitly chose a save.
  // Also skip when a fresh new game is pending — pendingGameSetup takes precedence over any
  // existing save so the finished-game state is never replayed on top of the new session.
  const restoredRef = React.useRef(pendingGameSetup != null || pendingLoadSave != null);
  const [rxAutoSave, setRxAutoSave] = React.useState<SaveRecord | null>(null);
  React.useEffect(() => {
    if (restoredRef.current) return;
    const matched = resumeSlot(saves, getSeed()?.toString(36));
    if (!matched) return;
    restoredRef.current = true;
    setRxAutoSave(matched);
  }, [saves]);

  // Restore state from the RxDB save as soon as it is loaded and auto-activate the session.
  // Guard against double-dispatch if customTeams updates after the initial restore.
  const prevRxAutoSaveRef = React.useRef<SaveRecord | null>(null);
  React.useEffect(() => {
    if (!rxAutoSave || rxAutoSave === prevRxAutoSaveRef.current) return;
    if (customTeamsLoading) return; // defer until custom teams are loaded
    prevRxAutoSaveRef.current = rxAutoSave;
    const { stateSnapshot: snap } = rxAutoSave;
    if (!snap) return;
    const setup = managerSetupForRestore(rxAutoSave);
    restoreInput(snap, setup.managedTeam !== null);
    seasonGameIdRef.current = undefined;
    if (snap.rngState !== null) {
      restoreSeed(rxAutoSave.seed);
      restoreRng(snap.rngState);
    } else {
      reinitSeed(rxAutoSave.seed);
    }
    dispatch({
      type: "restore_game",
      payload: {
        ...snap.state,
        teamLabels: resolveRestoreLabels(snap.state, customTeams),
      },
    });
    setStrategy(setup.strategy);
    setManagerModeAllowed(setup.seasonGameId == null || setup.managedTeam !== null);
    setManagedTeam(setup.managedTeam ?? 0);
    setManagerMode(setup.managerMode && setup.managedTeam !== null);
    maybeShowStealClampToast(setup.decisionValues, setShowStealClampToast);
    setDecisionValues(
      setup.decisionValues != null
        ? sanitizeManagerDecisionValues(setup.decisionValues)
        : getDefaultDecisionValues(),
    );
    rxSaveIdRef.current = rxAutoSave.id;
    rememberSlot(rxAutoSave.id);
    // If the restored save was already FINAL, mark it so history sync skips re-commit.
    setWasAlreadyFinalOnLoad(snap.state.gameOver === true);
    setGameActive(true);
    onGameSessionStarted?.();
  }, [
    dispatch,
    rxAutoSave,
    restoreInput,
    customTeams,
    customTeamsLoading,
    setStrategy,
    setManagedTeam,
    setManagerMode,
    setDecisionValues,
    onGameSessionStarted,
  ]);

  const handleStart = (
    homeTeam: string,
    awayTeam: string,
    homeTeamLabel: string,
    awayTeamLabel: string,
    managedTeam: 0 | 1 | null,
    playerOverrides: PlayerOverrides,
    seasonGameId?: string,
  ) => {
    // A fresh game is never "already final".
    const request = ++creation.current;
    rxSaveIdRef.current = null;
    setWasAlreadyFinalOnLoad(false);
    // Exhibition games (no seasonGameId) always allow manager mode.
    // League spectator games (seasonGameId set, managedTeam null) do not allow manager mode.
    setManagerModeAllowed(seasonGameId == null || managedTeam !== null);
    setManagerMode(managedTeam !== null);
    if (managedTeam !== null) {
      setManagedTeam(managedTeam);
    }
    dispatch({ type: "reset" });
    dispatchLog({ type: "reset" });
    dispatch({
      type: "setTeams",
      payload: {
        teams: [awayTeam, homeTeam],
        teamLabels: [awayTeamLabel, homeTeamLabel],
        playerOverrides: [playerOverrides.away, playerOverrides.home],
        lineupOrder: [playerOverrides.awayOrder, playerOverrides.homeOrder],
        ...(playerOverrides.awayBench !== undefined &&
          playerOverrides.homeBench !== undefined && {
            rosterBench: [playerOverrides.awayBench, playerOverrides.homeBench],
          }),
        ...(playerOverrides.awayPitchers !== undefined &&
          playerOverrides.homePitchers !== undefined && {
            rosterPitchers: [playerOverrides.awayPitchers, playerOverrides.homePitchers],
          }),
        ...(playerOverrides.awayHandedness !== undefined &&
          playerOverrides.homeHandedness !== undefined && {
            handednessByTeam: [playerOverrides.awayHandedness, playerOverrides.homeHandedness],
          }),
        ...(playerOverrides.startingPitcherIdx !== undefined && {
          startingPitcherIdx: playerOverrides.startingPitcherIdx,
        }),
      },
    });

    // Create a new RxDB save for this session (fire-and-forget).
    // currentSeedStr() returns the seed that was already initialized for this
    // page load — it does NOT generate a new one.
    // Skip for league season games (pendingGameSetup.disableSave === true) —
    // those are tracked via seasonGames records and must not appear in the
    // general Load Saved Game list. Career stats still commit via gameInstanceId.
    if (!pendingGameSetup?.disableSave) {
      const setup: GameSaveSetup = {
        strategy,
        managedTeam,
        managerMode: managedTeam !== null,
        homeTeam,
        awayTeam,
        decisionValues: sanitizeManagerDecisionValues(currentDecisionValues ?? {}),
      };
      createSave(
        {
          homeTeamId: homeTeam,
          awayTeamId: awayTeam,
          seed: currentSeedStr(),
          setup,
        },
        { name: `${awayTeamLabel} vs ${homeTeamLabel}` },
      )
        .then((id) => {
          // A newer start or an explicit restore owns the live buffer now.
          if (request === creation.current) attachCreatedSave(id);
        })
        .catch(() => {});
    }

    setGameActive(true);
    onGameSessionStarted?.();
    setGameKey((k) => k + 1);
  };

  const handleNewGame = () => {
    creation.current++;
    rxSaveIdRef.current = null;
    seasonGameIdRef.current = undefined;
    dispatch({ type: "reset" });
    dispatchLog({ type: "reset" });
    setGameActive(false);
    setManagerModeAllowed(true);
    setGameKey((k) => k + 1);
    // Navigate to /exhibition/new to start a fresh game.
    // onNewGame is optional only to support isolated unit tests; in production
    // GamePage always provides it.
    if (onNewGame) {
      onNewGame();
    } else if (process.env.NODE_ENV !== "production") {
      appLog.warn(
        "GameInner: onNewGame was not provided. " +
          "In production this prop must always be supplied by GamePage.",
      );
    }
  };

  // Keep a stable ref to handleStart so the pendingGameSetup effect can call
  // it without including it in the dependency array (it captures many setters).
  const handleStartRef = React.useRef(handleStart);
  handleStartRef.current = handleStart;

  // Auto-start the game when AppShell delivers a setup from /exhibition/new.
  const prevPendingSetup = React.useRef<ExhibitionGameSetup | null>(null);
  React.useEffect(() => {
    if (!pendingGameSetup) return;
    if (pendingGameSetup === prevPendingSetup.current) return;
    prevPendingSetup.current = pendingGameSetup;
    // Prevent auto-resume from overwriting this fresh session even if RxDB saves
    // load asynchronously after this effect fires.
    restoredRef.current = true;
    // Capture the season game ID so useSeasonGameSync can record the result
    // after the game ends. Clear previous session's ID first.
    seasonGameIdRef.current = pendingGameSetup.seasonGameId;
    // If the setup carries a seed (e.g. league season games), reinit the PRNG
    // here — at the correct point in the bootstrap sequence — rather than in
    // the utility that builds the setup object.
    if (pendingGameSetup.seed != null) {
      reinitSeed(pendingGameSetup.seed);
    }
    handleStartRef.current(
      pendingGameSetup.homeTeam,
      pendingGameSetup.awayTeam,
      pendingGameSetup.homeTeamLabel,
      pendingGameSetup.awayTeamLabel,
      pendingGameSetup.managedTeam,
      pendingGameSetup.playerOverrides,
      pendingGameSetup.seasonGameId,
    );
    onConsumeGameSetup?.();
  }, [pendingGameSetup, onConsumeGameSetup]);

  // Restore game state when AppShell delivers a save loaded from the /saves page.
  const prevPendingLoad = React.useRef<SaveRecord | null>(null);
  React.useEffect(() => {
    if (!pendingLoadSave) {
      prevPendingLoad.current = null;
      return;
    }
    if (customTeamsLoading) return;
    if (pendingLoadSave === prevPendingLoad.current) return;
    prevPendingLoad.current = pendingLoadSave;

    const snap = pendingLoadSave.stateSnapshot;
    if (!snap) {
      // No snapshot available — clear the pending state but don't restore.
      onConsumePendingLoad?.();
      return;
    }

    seasonGameIdRef.current = undefined;
    if (snap.rngState !== null) {
      restoreSeed(pendingLoadSave.seed);
      restoreRng(snap.rngState);
    } else {
      reinitSeed(pendingLoadSave.seed);
    }
    dispatch({
      type: "restore_game",
      payload: {
        ...snap.state,
        teamLabels: resolveRestoreLabels(snap.state, customTeams),
      },
    });

    const setup = managerSetupForRestore(pendingLoadSave);
    restoreInput(snap, setup.managedTeam !== null);
    setManagerModeAllowed(setup.seasonGameId == null || setup.managedTeam !== null);
    setManagerMode(setup.managerMode && setup.managedTeam !== null);
    setManagedTeam(setup.managedTeam ?? 0);
    setStrategy(setup.strategy);
    maybeShowStealClampToast(setup.decisionValues, setShowStealClampToast);
    setDecisionValues(
      setup.decisionValues != null
        ? sanitizeManagerDecisionValues(setup.decisionValues)
        : getDefaultDecisionValues(),
    );

    rxSaveIdRef.current = pendingLoadSave.id;
    rememberSlot(pendingLoadSave.id);
    // If the loaded save was already FINAL, mark it so history sync skips re-commit.
    setWasAlreadyFinalOnLoad(snap.state.gameOver === true);
    setGameActive(true);
    onGameSessionStarted?.();
    onConsumePendingLoad?.();
  }, [
    pendingLoadSave,
    dispatch,
    restoreInput,
    customTeams,
    customTeamsLoading,
    setManagerMode,
    setManagedTeam,
    setStrategy,
    setDecisionValues,
    onGameSessionStarted,
    onConsumePendingLoad,
  ]);

  // ── Modal-triggered save load ─────────────────────────────────────────────
  // Directly restores game state when the user loads a save from within the
  // running game via the SavesModal. The scheduler's effect-level gameOver guard
  // and the cancelled flag are sufficient to resume/restart auto-play — no
  // false→true gameActive dance needed now that the scheduler no longer reads
  // gameStateRef inside the timeout callback (the stale-ref guard was removed).
  const handleModalLoad = React.useCallback(
    (slot: SaveRecord) => {
      const snap = slot.stateSnapshot;
      if (!snap) return;

      // Prevent the auto-resume effect from re-running while we restore.
      restoredRef.current = true;
      seasonGameIdRef.current = undefined;

      if (snap.rngState !== null) {
        restoreSeed(slot.seed);
        restoreRng(snap.rngState);
      } else {
        reinitSeed(slot.seed);
      }
      dispatch({
        type: "restore_game",
        payload: {
          ...snap.state,
          teamLabels: resolveRestoreLabels(snap.state, customTeams),
        },
      });

      const setup = managerSetupForRestore(slot);
      restoreInput(snap, setup.managedTeam !== null);
      setManagerModeAllowed(setup.seasonGameId == null || setup.managedTeam !== null);
      setManagerMode(setup.managerMode && setup.managedTeam !== null);
      setManagedTeam(setup.managedTeam ?? 0);
      setStrategy(setup.strategy);
      maybeShowStealClampToast(setup.decisionValues, setShowStealClampToast);
      setDecisionValues(
        setup.decisionValues != null
          ? sanitizeManagerDecisionValues(setup.decisionValues)
          : getDefaultDecisionValues(),
      );

      rxSaveIdRef.current = slot.id;
      rememberSlot(slot.id);
      // If the loaded save was already FINAL, mark it so history sync skips re-commit.
      setWasAlreadyFinalOnLoad(snap.state.gameOver === true);
      setGameActive(true); // no-op if already active; triggers scheduler if game was over
      onGameSessionStarted?.();
    },
    [
      dispatch,
      restoreInput,
      customTeams,
      setManagerMode,
      setManagedTeam,
      setStrategy,
      setDecisionValues,
      onGameSessionStarted,
    ],
  );

  // Two windows can be paused on the same saved prompt. Retire the stale
  // controls as soon as the other window's answer is committed. The reader
  // must stay paused so it does not start a second simulation on resume.
  React.useEffect(() => {
    if (!gameActive || !game.pendingDecision || !game.gameInstanceId) return;
    const slot = saves.find(({ id }) => id === rxSaveIdRef.current);
    const newer = slot?.stateSnapshot?.state;
    if (
      !slot ||
      !newer ||
      newer.gameInstanceId !== game.gameInstanceId ||
      newer.pitchKey < game.pitchKey ||
      (newer.decisionLog?.length ?? 0) <= game.decisionLog.length ||
      !game.decisionLog.every((entry, i) => entry === newer.decisionLog[i])
    )
      return;
    setPaused(true);
    handleModalLoad(slot);
  }, [
    gameActive,
    game.pendingDecision,
    game.gameInstanceId,
    game.pitchKey,
    game.decisionLog,
    saves,
    setPaused,
    handleModalLoad,
  ]);

  return (
    <>
      {showStealClampToast && (
        /* role="status" implies aria-live="polite" — no need to add it explicitly */
        <StealClampNotice role="status" data-testid="steal-clamp-notice">
          <span>Steal threshold updated to 65% (minimum)</span>
          <button
            type="button"
            aria-label="Dismiss steal threshold notice"
            onClick={() => setShowStealClampToast(false)}
          >
            ×
          </button>
        </StealClampNotice>
      )}
      <GameDiv>
        <LineScore presentationState={presentedState} />
        <ManagerSession.Provider value={session}>
          <GameControls
            key={gameKey}
            onNewGame={handleNewGame}
            gameStarted={gameActive}
            onLoadSave={handleModalLoad}
            onBackToHome={onBackToHome}
            isCommitting={isCommitting}
            managerModeAllowed={managerModeAllowed}
            onPlaybackChange={setPlayback}
            pauseRef={pauseRef}
            muted={muted}
            fullscreenControls={fullscreenControls}
            managerHost={managerHost}
            fieldViewMode={fieldViewMode}
            broadcastPacing={broadcastPacer}
            presentationGameOver={presentedState?.gameOver}
          />
        </ManagerSession.Provider>
        <GameBody>
          <FieldPanel>
            <FieldView
              playback={playback}
              player={{
                setPaused,
                muted,
                setMuted,
                decision: Boolean(pendingDecision && !presentedState),
              }}
              gameStarted={gameActive}
              gameOver={presentedState?.gameOver ?? gameOver}
              onFullscreenControls={setFullscreenControls}
              onManagerControls={setManagerHost}
              customTeams={customTeams}
              mode={fieldViewMode}
              onModeChange={changeFieldMode}
              pacer={broadcastPacer}
              onPresentedState={setPresentedState}
            />
          </FieldPanel>
          <LogPanel data-testid="log-panel">
            <TeamTabBar teams={teams} activeTeam={activeTeam} onSelect={setActiveTeam} />
            <PlayerStatsPanel activeTeam={activeTeam} presentationState={presentedState} />
            <HitLog activeTeam={activeTeam} presentationState={presentedState} />
            <Announcements presentationLog={presentedState ? presentation?.log : undefined} />
          </LogPanel>
        </GameBody>
      </GameDiv>
    </>
  );
};

export default GameInner;
