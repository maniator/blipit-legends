import * as React from "react";

import { track } from "@feat/broadcast/analytics/events";
import BetaNote from "@feat/broadcast/components/BetaNote";
import { useBroadcastSettings } from "@feat/broadcast/components/settings";
import type { GameView } from "@feat/broadcast/components/ViewSwitcher";
import VoiceQuestion from "@feat/broadcast/components/VoiceQuestion";
import { broadcastSupport } from "@feat/broadcast/support";
import { useGameHistorySync } from "@feat/careerStats/hooks/useGameHistorySync";
import { resolveRestoreLabels } from "@feat/customTeams/adapters/customTeamAdapter";
import { reportGameStarted, useGameFinishedReport } from "@feat/gameplay/analytics/useGameReports";
import Announcements from "@feat/gameplay/components/Announcements";
import Diamond from "@feat/gameplay/components/Diamond";
import GameControls from "@feat/gameplay/components/GameControls";
import GameNote from "@feat/gameplay/components/GameNote";
import HitLog from "@feat/gameplay/components/HitLog";
import LineScore from "@feat/gameplay/components/LineScore";
import PitchNoteCard from "@feat/gameplay/components/PitchNoteCard";
import PlayerStatsPanel from "@feat/gameplay/components/PlayerStatsPanel";
import TeamTabBar from "@feat/gameplay/components/TeamTabBar";
import UmpireCrew from "@feat/gameplay/components/UmpireCrew";
import { describeWeather, weatherForSeed } from "@feat/gameplay/context/ballInPlay";
import type { GameAction, State, Strategy } from "@feat/gameplay/context/index";
import { useGameContext } from "@feat/gameplay/context/index";
import type { ManagerDecisionValues } from "@feat/gameplay/context/managerDecisionValues";
import {
  getDefaultDecisionValues,
  sanitizeManagerDecisionValues,
  STEAL_PCT_MIN,
} from "@feat/gameplay/context/managerDecisionValues";
import { useIsNewEngineGame } from "@feat/gameplay/context/newEngine";
import { PresentationProvider } from "@feat/gameplay/context/presentation";
import { isNewEngineOn } from "@feat/gameplay/engineAdapter/switch";
import { useTellGameMoment } from "@feat/gameplay/hooks/useTellGameMoment";
import { umpiresForSeed } from "@feat/gameplay/umpires/assignUmpires";
import { buildSetTeamsPayload } from "@feat/gameplay/utils/buildSetTeamsPayload";
import { useSeasonGameProgress } from "@feat/leagues/hooks/useSeasonGameProgress";
import { useSeasonGameSync } from "@feat/leagues/hooks/useSeasonGameSync";
import {
  isSeasonGameOpen,
  lastSeasonGameId,
  markOtherGameStarted,
  readSeasonGameProgress,
} from "@feat/leagues/storage/seasonGameProgress";
import { isLeagueCopy, leagueCopyId, leagueGameIdOfSave } from "@feat/leagues/utils/leagueSave";
import { ActionBtn } from "@feat/saves/components/SaveSlotList/styles";
import { type GameProgress, useRxdbGameSync } from "@feat/saves/hooks/useRxdbGameSync";
import { useSaveStore } from "@feat/saves/hooks/useSaveStore";
import { forgetLeftGame, type LeftGame, readLeftGame } from "@feat/saves/storage/leftGame";
import { SaveStore } from "@feat/saves/storage/saveStore";
import {
  forgetStartedGame,
  keepStartedGame,
  readStartedGame,
  type StartedGame,
} from "@feat/saves/storage/startedGame";
import Icon from "@shared/components/Icon";
import StatusBanner from "@shared/components/StatusBanner";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";
import { appLog } from "@shared/utils/logger";
import { getSeed, peekSeed, reinitSeed, restoreRng, restoreSeed } from "@shared/utils/rng";
import { currentSeedStr } from "@shared/utils/saves";
import { useLocalStorage } from "usehooks-ts";

import { generateGameInstanceId, generateSaveId } from "@storage/generateId";
import type { ExhibitionGameSetup } from "@storage/types";
import type { GameSaveSetup, SaveRecord } from "@storage/types";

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

/** A save of a league game needs a look at its season first, so it opens only when it is picked. */
const canResume = (save: SaveRecord): boolean =>
  save.stateSnapshot != null && leagueGameIdOfSave(save) === null;

/**
 * Finds the game to continue: the one this tab was playing, else a seed+snapshot match, else any
 * snapshot.
 */
const findMatchedSave = (saves: SaveRecord[], left: LeftGame | null): ResumableGame | null => {
  const leftSave = left && saves.find(({ id }) => id === left.id);
  // The save is only ahead when the game went on somewhere else.
  if (leftSave) return leftSave.progressIdx > left.progressIdx ? leftSave : left;
  const currentSeed = getSeed()?.toString(36);
  let anySnapshot: SaveRecord | null = null;
  for (const s of saves) {
    if (!canResume(s)) continue;
    if (currentSeed != null && s.seed === currentSeed) return s; // best match
    if (anySnapshot == null) anySnapshot = s; // first snapshot fallback
  }
  return anySnapshot;
};

/**
 * The id under which a restored game's career stats are stored. A save made during a season game
 * is a copy: its stats must not take the place of the season game's own.
 */
const resolveInstanceId = ({ id, setup }: Pick<ResumableGame, "id" | "setup">, state: State) => {
  if (setup.seasonGameId) return setup.seasonGameId;
  const seasonGameId = leagueGameIdOfSave({ setup, stateSnapshot: { state, rngState: null } });
  return seasonGameId ? leagueCopyId(id, seasonGameId) : state.gameInstanceId;
};

/** Stores right away that a save goes on as a copy, so that a reload finds it as one. */
const keepAsLeagueCopy = (save: SaveRecord) => {
  const snapshot = save.stateSnapshot;
  if (!snapshot || leagueGameIdOfSave(save) === null) return;
  const state = { ...snapshot.state, gameInstanceId: resolveInstanceId(save, snapshot.state) };
  SaveStore.updateProgress(save.id, state.pitchKey, {
    stateSnapshot: { ...snapshot, state },
  }).catch((err: unknown) => {
    appLog.error("GameInner: could not store that a save is a copy", err);
  });
};

/** What it takes to continue a game: a save, or a season game with an empty id. */
type ResumableGame = Pick<SaveRecord, "id" | "seed" | "setup" | "stateSnapshot">;

/** Sits below the presentation provider, where a half-inning ends when the viewer sees it end. */
const GameMomentTeller: React.FunctionComponent<{
  game: Parameters<typeof useTellGameMoment>[0];
}> = ({ game }) => {
  useTellGameMoment(game);
  return null;
};

/** Asks before a reload or a closed tab loses the game. */
const useWarnBeforeLeaving = (wouldLose: boolean): void => {
  React.useEffect(() => {
    if (!wouldLose) return;
    const warn = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [wouldLose]);
};

interface Props {
  /** Shared buffer populated by GameProviderWrapper's onDispatch callback. */
  actionBufferRef?: React.MutableRefObject<GameAction[]>;
  /** Routes back to the Home screen in AppShell. */
  onBackToHome?: () => void;
  /** Called when the in-game New Game button is clicked; navigates to /exhibition/new. */
  onNewGame?: () => void;
  /** Called when a game starts or a save is loaded, with false once it is known not to be saved. */
  onGameSessionStarted?: (canResume?: boolean) => void;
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
  const { dispatch, dispatchLog, teams, gameOver, gameInstanceId } = useGameContext();
  const [managerMode, setManagerMode] = useLocalStorage("managerMode", false);
  const [managedTeam, setManagedTeam] = useLocalStorage<0 | 1>("managedTeam", 0);
  const [strategy, setStrategy] = useLocalStorage<Strategy>("strategy", "balanced");
  const [currentDecisionValues, setDecisionValues] = useLocalStorage<ManagerDecisionValues>(
    "managerDecisionValues",
    // Use getDefaultDecisionValues() so the A/B experiment variant is respected
    // when no value is stored in localStorage yet.
    getDefaultDecisionValues(),
  );

  const [storedView, setGameView] = useLocalStorage<GameView>("gameView", "classic");
  const [broadcastSettings] = useBroadcastSettings();
  // Why 3D is off for the rest of this session; the stored preference is left alone.
  const [broadcastProblem] = React.useState<string | null>(broadcastSupport);
  // A failed start may be a lost connection, so choosing 3D again tries again.
  const [broadcastFailure, setBroadcastFailure] = React.useState<string | null>(null);
  const canBroadcast = broadcastProblem === null || broadcastSettings.watching === "radio";
  const gameView: GameView =
    storedView === "broadcast" && canBroadcast && broadcastFailure === null
      ? "broadcast"
      : "classic";
  const handleViewChange = React.useCallback(
    (view: GameView) => {
      setBroadcastFailure(null);
      setGameView(view);
      track("game_view_chosen", { view, place: "game" });
    },
    [setGameView],
  );
  const inBroadcast = gameView === "broadcast";

  // Custom team docs for resolving display names when restoring legacy saves.
  // Used directly in restore callbacks and effects; no ref needed since
  // resolveRestoreLabels returns existing labels unchanged for new saves.
  const { teams: customTeams, loading: customTeamsLoading } = useCustomTeams();

  const [gameKey, setGameKey] = React.useState(0);
  const [gameActive, setGameActive] = React.useState(false);
  const [managerModeAllowed, setManagerModeAllowed] = React.useState(true);
  const [activeTeam, setActiveTeam] = React.useState<0 | 1>(0);
  // One-time dismissible toast shown when a loaded save's steal threshold is clamped.
  const [showStealClampToast, setShowStealClampToast] = React.useState(false);

  // Fallback buffer when rendered without the Game wrapper (e.g. in tests).
  const localBufferRef = React.useRef<GameAction[]>([]);
  const actionBufferRef = externalBufferRef ?? localBufferRef;

  // Tracks the RxDB save ID for the current game session.
  const rxSaveIdRef = React.useRef<string | null>(null);

  // Tracks the season game ID for the current session (undefined for exhibition games).
  // Set when a league season game setup is consumed; cleared on new-game reset.
  const seasonGameIdRef = React.useRef<string | undefined>(undefined);

  // True when the currently-loaded save was already in FINAL state on load.
  // Prevents useGameHistorySync from re-committing stats for a completed game.
  const [wasAlreadyFinalOnLoad, setWasAlreadyFinalOnLoad] = React.useState(false);

  const management = {
    strategy,
    managerMode,
    managedTeam: managerModeAllowed ? managedTeam : null,
    decisionValues: currentDecisionValues,
  };
  const { captureProgress } = useRxdbGameSync(rxSaveIdRef, actionBufferRef, {
    gameShown: gameActive,
    setup: {
      ...management,
      ...(seasonGameIdRef.current && { seasonGameId: seasonGameIdRef.current }),
    },
    wasAlreadyFinalOnLoad,
  });
  // The started game whose save is still being made. If another game takes its place first,
  // `leftAt` keeps where it stood, because by then the state on screen is the other game's.
  const gameBeingSavedRef = React.useRef<{ leftAt?: GameProgress } | null>(null);
  const leaveGameBeingSaved = React.useCallback(() => {
    forgetStartedGame();
    forgetLeftGame();
    if (!gameBeingSavedRef.current) return;
    gameBeingSavedRef.current.leftAt = captureProgress();
    gameBeingSavedRef.current = null;
    // Its plays were waiting for its save and must not end up in the other game's.
    actionBufferRef.current.length = 0;
  }, [captureProgress, actionBufferRef]);

  const { isCommitting } = useGameHistorySync(rxSaveIdRef, wasAlreadyFinalOnLoad, seasonGameIdRef);
  useSeasonGameSync(seasonGameIdRef);
  useSeasonGameProgress(seasonGameIdRef, management, gameKey);
  useGameFinishedReport({
    gameActive,
    gameOver,
    wasAlreadyFinalOnLoad,
    managed: managerMode,
    view: gameView,
  });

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
  // A game whose first save was cut off by a reload is started again instead.
  const [startedGame] = React.useState(() =>
    pendingGameSetup != null || pendingLoadSave != null ? null : readStartedGame(),
  );
  const restoredRef = React.useRef(
    pendingGameSetup != null || pendingLoadSave != null || startedGame != null,
  );
  const [rxAutoSave, setRxAutoSave] = React.useState<ResumableGame | null>(null);
  // Where this tab's game stood when the page was reloaded or left, ahead of what its save holds.
  const [leftGame] = React.useState(() => (restoredRef.current ? null : readLeftGame()));
  // Set once it is certain that there is no game to show: a reload with nothing to continue, or
  // a save that was never filled in.
  const [nothingToContinue, setNothingToContinue] = React.useState(false);

  // After a reload the last game continues. If that was a season game, no save replaces it.
  const [seasonGameLeft] = React.useState(() =>
    restoredRef.current || leftGame !== null ? null : lastSeasonGameId(),
  );
  React.useEffect(() => {
    if (restoredRef.current) return;
    let cancelled = false;
    const progress = seasonGameLeft === null ? null : readSeasonGameProgress(seasonGameLeft);
    const findGame = async (): Promise<ResumableGame | "saved" | null> => {
      if (seasonGameLeft === null) {
        const all = await SaveStore.listSaves();
        return all.some((save) => canResume(save) || save.id === leftGame?.id) ? "saved" : null;
      }
      const open = progress !== null && (await isSeasonGameOpen(progress.setup.seasonGameId));
      return open ? { ...progress, id: "" } : null;
    };
    findGame()
      .catch((err: unknown) => {
        appLog.warn("GameInner: could not look for a game to continue:", err);
        return null;
      })
      .then((found) => {
        // The player may have loaded a save in the meantime.
        if (cancelled || restoredRef.current || found === "saved") return;
        if (found) {
          restoredRef.current = true;
          setRxAutoSave(found);
        } else {
          setNothingToContinue(true);
        }
      });
    return () => {
      cancelled = true;
    };
  }, [seasonGameLeft, leftGame]);

  React.useEffect(() => {
    if (restoredRef.current || seasonGameLeft !== null) return;
    const matched = findMatchedSave(saves, leftGame);
    if (!matched) return;
    restoredRef.current = true;
    setRxAutoSave(matched);
  }, [saves, seasonGameLeft, leftGame]);

  // Restore state from the RxDB save as soon as it is loaded and auto-activate the session.
  // Guard against double-dispatch if customTeams updates after the initial restore.
  const prevRxAutoSaveRef = React.useRef<ResumableGame | null>(null);
  React.useEffect(() => {
    if (!rxAutoSave || rxAutoSave === prevRxAutoSaveRef.current) return;
    if (customTeamsLoading) return; // defer until custom teams are loaded
    prevRxAutoSaveRef.current = rxAutoSave;
    const { stateSnapshot: snap, setup } = rxAutoSave;
    if (!snap) return;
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
        gameInstanceId: resolveInstanceId(rxAutoSave, snap.state),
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
    // A season game has no save of its own; its result goes to the season instead.
    rxSaveIdRef.current = rxAutoSave.id || null;
    seasonGameIdRef.current = setup.seasonGameId;
    // If the restored save was already FINAL, mark it so history sync skips re-commit.
    setWasAlreadyFinalOnLoad(snap.state.gameOver === true);
    setGameActive(true);
    onGameSessionStarted?.();
  }, [
    dispatch,
    rxAutoSave,
    customTeams,
    customTeamsLoading,
    setStrategy,
    setManagedTeam,
    setManagerMode,
    setDecisionValues,
    onGameSessionStarted,
  ]);

  // The new engine's games can't be saved yet. Where it is switched on but could not be loaded,
  // or can't play these teams, today's engine plays, and that game is saved like any other.
  const isNewEngineGame = useIsNewEngineGame();
  const saveIfClassicRef = React.useRef<(() => void) | null>(null);
  React.useEffect(() => {
    const save = saveIfClassicRef.current;
    saveIfClassicRef.current = null;
    if (!isNewEngineGame) save?.();
    // One start at a time: the key changes together with the game.
  }, [gameKey, isNewEngineGame]);
  // Without a save there is nothing to come back to, so nothing may offer that.
  React.useEffect(() => {
    if (isNewEngineGame) onGameSessionStarted?.(false);
  }, [gameKey, isNewEngineGame, onGameSessionStarted]);
  useWarnBeforeLeaving(isNewEngineGame && !gameOver);

  const handleStart = (
    start: ExhibitionGameSetup,
    { saveId, gameInstanceId }: Pick<StartedGame, "saveId" | "gameInstanceId"> = {
      saveId: generateSaveId(),
      gameInstanceId: generateGameInstanceId(),
    },
  ) => {
    const {
      homeTeam,
      awayTeam,
      homeTeamLabel,
      awayTeamLabel,
      managedTeam,
      playerOverrides,
      seasonGameId,
      umpires,
    } = start;
    // League games stay on today's engine until the new one can keep their results.
    const onNewEngine = isNewEngineOn() && seasonGameId === undefined;
    leaveGameBeingSaved();
    markOtherGameStarted();
    // A fresh game is never "already final".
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
        ...buildSetTeamsPayload({
          homeTeam,
          awayTeam,
          homeTeamLabel,
          awayTeamLabel,
          playerOverrides,
          seasonGameId,
          umpires: umpires ?? umpiresForSeed(currentSeedStr()),
          gameInstanceId,
        }),
        ...(onNewEngine && { newEngineSeed: getSeed() ?? 0 }),
      },
    });
    // Until its own save is there, nothing may be written to an older one.
    if (onNewEngine) rxSaveIdRef.current = null;

    dispatchLog({ type: "log", payload: describeWeather(weatherForSeed(peekSeed())) });

    // Create a new RxDB save for this session (fire-and-forget).
    // currentSeedStr() returns the seed that was already initialized for this
    // page load — it does NOT generate a new one.
    // Skip for league season games (pendingGameSetup.disableSave === true) —
    // those are tracked via seasonGames records and must not appear in the
    // general Load Saved Game list. Career stats still commit via gameInstanceId.
    const saveNewGame = () => {
      const setup: GameSaveSetup = {
        strategy,
        managedTeam,
        managerMode: managedTeam !== null,
        homeTeam,
        awayTeam,
        decisionValues: sanitizeManagerDecisionValues(currentDecisionValues ?? {}),
      };
      keepStartedGame({ saveId, gameInstanceId, setup: { ...start, seed: currentSeedStr() } });
      const beingSaved: { leftAt?: GameProgress } = {};
      gameBeingSavedRef.current = beingSaved;
      createSave(
        {
          homeTeamId: homeTeam,
          awayTeamId: awayTeam,
          seed: currentSeedStr(),
          setup,
        },
        { id: saveId, name: `${awayTeamLabel} vs ${homeTeamLabel}` },
      )
        .then(async (id) => {
          if (!beingSaved.leftAt) {
            rxSaveIdRef.current = id;
            gameBeingSavedRef.current = null;
          }
          // Without this first snapshot, a game left in its first half could not be loaded.
          const { pitchKey, summary } = beingSaved.leftAt ?? captureProgress();
          await SaveStore.updateProgress(id, pitchKey, summary);
        })
        .catch((err: unknown) => {
          appLog.error("GameInner: could not save the new game", err);
        });
    };
    if (!pendingGameSetup?.disableSave) {
      if (onNewEngine) saveIfClassicRef.current = saveNewGame;
      else saveNewGame();
    }

    setGameActive(true);
    reportGameStarted(managedTeam !== null, gameView);
    onGameSessionStarted?.();
    setGameKey((k) => k + 1);
  };

  const handleNewGame = () => {
    leaveGameBeingSaved();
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
    leaveGameBeingSaved();
    // Prevent auto-resume from overwriting this fresh session even if RxDB saves
    // load asynchronously after this effect fires.
    restoredRef.current = true;
    // A season game that was left before its end continues where it was, managed or watched as
    // just chosen.
    const { seasonGameId } = pendingGameSetup;
    const kept = seasonGameId ? readSeasonGameProgress(seasonGameId) : null;
    if (kept) {
      const { managedTeam: chosenTeam } = pendingGameSetup;
      const setup = { ...kept.setup, managedTeam: chosenTeam, managerMode: chosenTeam !== null };
      setRxAutoSave({ ...kept, setup, id: "" });
      onConsumeGameSetup?.();
      return;
    }
    // Capture the season game ID so useSeasonGameSync can record the result
    // after the game ends. Clear previous session's ID first.
    seasonGameIdRef.current = pendingGameSetup.seasonGameId;
    // If the setup carries a seed (e.g. league season games), reinit the PRNG
    // here — at the correct point in the bootstrap sequence — rather than in
    // the utility that builds the setup object.
    if (pendingGameSetup.seed != null) {
      reinitSeed(pendingGameSetup.seed);
    }
    handleStartRef.current(pendingGameSetup);
    onConsumeGameSetup?.();
  }, [pendingGameSetup, onConsumeGameSetup, leaveGameBeingSaved]);

  const prevStartedGame = React.useRef<StartedGame | null>(null);
  React.useEffect(() => {
    if (!startedGame || startedGame === prevStartedGame.current) return;
    prevStartedGame.current = startedGame;
    reinitSeed(startedGame.setup.seed);
    handleStartRef.current(startedGame.setup, startedGame);
  }, [startedGame]);

  // Restore game state when AppShell delivers a save loaded from the /saves page.
  const prevPendingLoad = React.useRef<SaveRecord | null>(null);
  React.useEffect(() => {
    if (!pendingLoadSave) return;
    if (pendingLoadSave === prevPendingLoad.current) return;
    prevPendingLoad.current = pendingLoadSave;

    const snap = pendingLoadSave.stateSnapshot;
    if (!snap) {
      // No snapshot available — clear the pending state but don't restore.
      setNothingToContinue(true);
      onConsumePendingLoad?.();
      return;
    }
    leaveGameBeingSaved();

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
        gameInstanceId: resolveInstanceId(pendingLoadSave, snap.state),
      },
    });

    const setup = pendingLoadSave.setup;
    markOtherGameStarted();
    seasonGameIdRef.current = setup.seasonGameId;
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

    keepAsLeagueCopy(pendingLoadSave);
    rxSaveIdRef.current = pendingLoadSave.id;
    // If the loaded save was already FINAL, mark it so history sync skips re-commit.
    setWasAlreadyFinalOnLoad(snap.state.gameOver === true);
    setGameActive(true);
    onGameSessionStarted?.();
    onConsumePendingLoad?.();
    return () => {
      prevPendingLoad.current = null;
    };
  }, [
    pendingLoadSave,
    dispatch,
    customTeams,
    setManagerMode,
    setManagedTeam,
    setStrategy,
    setDecisionValues,
    onGameSessionStarted,
    onConsumePendingLoad,
    leaveGameBeingSaved,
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
      leaveGameBeingSaved();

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
          gameInstanceId: resolveInstanceId(slot, snap.state),
        },
      });

      const { setup } = slot;
      markOtherGameStarted();
      // The league game being watched, if any, ends here: its result must not come from this save.
      seasonGameIdRef.current = setup.seasonGameId;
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

      keepAsLeagueCopy(slot);
      rxSaveIdRef.current = slot.id;
      // If the loaded save was already FINAL, mark it so history sync skips re-commit.
      setWasAlreadyFinalOnLoad(snap.state.gameOver === true);
      setGameActive(true); // no-op if already active; triggers scheduler if game was over
      onGameSessionStarted?.();
    },
    [
      dispatch,
      customTeams,
      setManagerMode,
      setManagedTeam,
      setStrategy,
      setDecisionValues,
      onGameSessionStarted,
      leaveGameBeingSaved,
    ],
  );

  const noGame = nothingToContinue && !gameActive;

  return (
    <PresentationProvider active={inBroadcast} instant={broadcastSettings.pacing === "instant"}>
      <GameMomentTeller game={gameActive ? "playing" : nothingToContinue ? "none" : "opening"} />
      {noGame && (
        <StatusBanner
          variant="info"
          title="No game in progress"
          action={
            <ActionBtn type="button" onClick={handleNewGame} data-testid="no-game-new-game-button">
              New game
            </ActionBtn>
          }
        >
          There is no saved game to continue here.
        </StatusBanner>
      )}
      {gameActive && isLeagueCopy(gameInstanceId) && (
        <GameNote variant="info" title="Copy of a league game">
          This league game can&apos;t be played for its season any more, so the result here
          won&apos;t count in the standings.
        </GameNote>
      )}
      {showStealClampToast && (
        /* role="status" implies aria-live="polite" — no need to add it explicitly */
        <StealClampNotice role="status" data-testid="steal-clamp-notice">
          <span>Steal threshold updated to 65% (minimum)</span>
          <button
            type="button"
            aria-label="Dismiss steal threshold notice"
            onClick={() => setShowStealClampToast(false)}
          >
            <Icon name="close" />
          </button>
        </StealClampNotice>
      )}
      <GameDiv $broadcast={inBroadcast} data-engine={isNewEngineGame ? "new" : "classic"}>
        {!inBroadcast && <LineScore />}
        <GameControls
          key={gameKey}
          onNewGame={handleNewGame}
          gameStarted={gameActive}
          onLoadSave={handleModalLoad}
          onBackToHome={onBackToHome}
          isCommitting={isCommitting}
          managerModeAllowed={managerModeAllowed}
          view={gameView}
          onViewChange={handleViewChange}
          broadcastProblem={broadcastProblem}
          broadcastFailure={broadcastFailure}
          onBroadcastUnavailable={setBroadcastFailure}
        />
        <GameBody $single={inBroadcast}>
          {!inBroadcast && (
            <FieldPanel>
              <Diamond />
            </FieldPanel>
          )}
          <LogPanel data-testid="log-panel">
            {inBroadcast && <BetaNote />}
            {inBroadcast && <VoiceQuestion />}
            <PitchNoteCard />
            <TeamTabBar teams={teams} activeTeam={activeTeam} onSelect={setActiveTeam} />
            <PlayerStatsPanel activeTeam={activeTeam} />
            <HitLog activeTeam={activeTeam} />
            <Announcements />
            <UmpireCrew />
          </LogPanel>
        </GameBody>
      </GameDiv>
    </PresentationProvider>
  );
};

export default GameInner;
