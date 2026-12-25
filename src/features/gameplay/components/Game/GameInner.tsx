import * as React from "react";

import { track } from "@blipit/broadcast/analytics/events";
import BetaNote from "@blipit/broadcast/components/BetaNote";
import { useBroadcastSettings } from "@blipit/broadcast/components/settings";
import type { GameView } from "@blipit/broadcast/components/ViewSwitcher";
import VoiceQuestion from "@blipit/broadcast/components/VoiceQuestion";
import { broadcastSupport } from "@blipit/broadcast/support";
import { useGameHistorySync } from "@feat/careerStats/hooks/useGameHistorySync";
import { resolveRestoreLabels } from "@feat/customTeams/adapters/customTeamAdapter";
import { type NotOpened, useNewGameKeeper } from "@feat/engineGames/hooks/useNewGameKeeper";
import { reportGameStarted, useGameFinishedReport } from "@feat/gameplay/analytics/useGameReports";
import Diamond from "@feat/gameplay/components/Diamond";
import GameControls from "@feat/gameplay/components/GameControls";
import GameNote from "@feat/gameplay/components/GameNote";
import LineScore from "@feat/gameplay/components/LineScore";
import PitchNoteCard from "@feat/gameplay/components/PitchNoteCard";
import PlayAnnouncer from "@feat/gameplay/components/PlayAnnouncer";
import PlayByPlay from "@feat/gameplay/components/PlayByPlay";
import PlayerStatsPanel from "@feat/gameplay/components/PlayerStatsPanel";
import TeamTabBar from "@feat/gameplay/components/TeamTabBar";
import UmpireCrew from "@feat/gameplay/components/UmpireCrew";
import { describeConditions, weatherForSeed } from "@feat/gameplay/context/ballInPlay";
import type { GameAction, State, Strategy } from "@feat/gameplay/context/index";
import { useGameContext } from "@feat/gameplay/context/index";
import type { ManagerDecisionValues } from "@feat/gameplay/context/managerDecisionValues";
import {
  getDefaultDecisionValues,
  sanitizeManagerDecisionValues,
  STEAL_PCT_MIN,
} from "@feat/gameplay/context/managerDecisionValues";
import {
  NewEngineContext,
  SaveNewGameContext,
  useIsNewEngineGame,
} from "@feat/gameplay/context/newEngine";
import { PresentationProvider } from "@feat/gameplay/context/presentation";
import { useTellGameMoment } from "@feat/gameplay/hooks/useTellGameMoment";
import { umpiresForSeed } from "@feat/gameplay/umpires/assignUmpires";
import { buildSetTeamsPayload } from "@feat/gameplay/utils/buildSetTeamsPayload";
import { canResume, findMatchedSave } from "@feat/gameplay/utils/gameToResume";
import { useSeasonGameProgress } from "@feat/leagues/hooks/useSeasonGameProgress";
import { useSeasonGameSync } from "@feat/leagues/hooks/useSeasonGameSync";
import {
  isSeasonGameOpen,
  lastSeasonGameId,
  markOtherGameStarted,
  readSeasonGameProgress,
  type SeasonGameProgress,
} from "@feat/leagues/storage/seasonGameProgress";
import { isLeagueCopy, leagueCopyId, leagueGameIdOfSave } from "@feat/leagues/utils/leagueSave";
import { reportSaveFailed } from "@feat/saves/analytics/saveReports";
import { ActionBtn } from "@feat/saves/components/SaveSlotList/styles";
import { type GameProgress, useRxdbGameSync } from "@feat/saves/hooks/useRxdbGameSync";
import { useSaveStore } from "@feat/saves/hooks/useSaveStore";
import { forgetLeftGame, readLeftGame, type ResumableGame } from "@feat/saves/storage/leftGame";
import { SaveStore } from "@feat/saves/storage/saveStore";
import {
  forgetStartedGame,
  keepStartedGame,
  readStartedGame,
  type StartedGame,
} from "@feat/saves/storage/startedGame";
import { keepTrying } from "@feat/saves/utils/keepTrying";
import { SaveIsGone } from "@feat/saves/utils/savesMoved";
import { setFreeSpaceOpen } from "@feat/space/freeSpace";
import { unsavedText, unsavedTitle } from "@feat/space/unsavedText";
import { useUnsaved } from "@feat/space/useUnsaved";
import Fold from "@shared/components/Fold";
import Icon from "@shared/components/Icon";
import StatusBanner from "@shared/components/StatusBanner";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";
import { appLog } from "@shared/utils/logger";
import { getSeed, peekSeed, reinitSeed, restoreRng, restoreSeed } from "@shared/utils/rng";
import { currentSeedStr } from "@shared/utils/saves";
import { withTimeOfDay } from "@shared/utils/timeOfDay";
import { useLocalStorage } from "usehooks-ts";

import { dismissUnsaved } from "@storage/deviceSpace";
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
const keepAsLeagueCopy = (save: ResumableGame) => {
  const snapshot = save.stateSnapshot;
  if (!snapshot || leagueGameIdOfSave(save) === null) return;
  const state = { ...snapshot.state, gameInstanceId: resolveInstanceId(save, snapshot.state) };
  SaveStore.updateProgress(save.id, state.pitchKey, {
    stateSnapshot: { ...snapshot, state },
  }).catch((err: unknown) => {
    appLog.error("GameInner: could not store that a save is a copy", err);
  });
};

const NOT_OPENED: Record<NotOpened, { title: string; text: string }> = {
  elsewhere: {
    title: "This game is open in another tab",
    text: "Play on there, or close it there and open the game here again.",
  },
  newer: {
    title: "This game was saved by a newer version of the app",
    text: "Reload the page to update the app, then open the game again. The save is unchanged.",
  },
  missing: { title: "This game isn't there any more", text: "Its save was deleted." },
  damaged: {
    title: "This game can't be opened",
    text: "The save is unchanged. You can still export it from the list of saves.",
  },
  "no engine": {
    title: "This game couldn't be opened",
    text: "Part of the app is missing. Reload the page and try again. The save is unchanged.",
  },
};

/** A league game is on no list of saves, and its season waits for a result. */
const leagueGameText = (why: NotOpened): string | null =>
  why === "damaged" || why === "missing"
    ? "To go on with the season, choose Simulate for this game on the schedule."
    : null;

/** Only the new engine finds a league game under its own id. */
const withId = (kept: SeasonGameProgress): ResumableGame => ({
  ...kept,
  id: kept.engineGame ? kept.setup.seasonGameId : "",
});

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
  /** Called when a game starts or a save is loaded. */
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
  // The side the season gives the player in a league game, or null when it is only watched.
  // Undefined in every other game, where the player picks the side and may change it.
  const [leagueTeam, setLeagueTeam] = React.useState<0 | 1 | null | undefined>(undefined);
  const [activeTeam, setActiveTeam] = React.useState<0 | 1>(0);
  const [detailsOpen, setDetailsOpen] = useLocalStorage("gameDetailsOpen", false);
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
    managedTeam: leagueTeam === undefined ? managedTeam : leagueTeam,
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
  const newEngine = React.useContext(NewEngineContext);
  const newGameKeeper = useNewGameKeeper(management);
  const { open: openNewGame, leave: leaveNewGame, current: currentKeeper } = newGameKeeper;
  /** Call it while that game is still on screen. */
  const setAsideGameBeingSaved = React.useCallback(() => {
    forgetStartedGame();
    forgetLeftGame();
    if (!gameBeingSavedRef.current) return;
    gameBeingSavedRef.current.leftAt = captureProgress();
    gameBeingSavedRef.current = null;
    // Its plays were waiting for its save and must not end up in the other game's.
    actionBufferRef.current.length = 0;
  }, [captureProgress, actionBufferRef]);
  // Another page. The game goes on from session storage when the player comes back.
  React.useEffect(
    () => () => {
      if (gameBeingSavedRef.current) gameBeingSavedRef.current.leftAt = captureProgress();
    },
    [captureProgress],
  );
  const leaveGameBeingSaved = React.useCallback(() => {
    setAsideGameBeingSaved();
    leaveNewGame();
  }, [setAsideGameBeingSaved, leaveNewGame]);

  const { isCommitting } = useGameHistorySync(
    rxSaveIdRef,
    wasAlreadyFinalOnLoad,
    seasonGameIdRef,
    newGameKeeper.current,
    newGameKeeper.notSaved === null,
  );
  useSeasonGameSync(seasonGameIdRef);
  useSeasonGameProgress(seasonGameIdRef, management, gameKey);
  const isNewEngineGame = useIsNewEngineGame();
  const [continued, setContinued] = React.useState(false);
  useGameFinishedReport({
    gameActive,
    gameOver,
    wasAlreadyFinalOnLoad,
    managed: managerMode,
    view: gameView,
    isNewEngine: isNewEngineGame,
    continued,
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
  const [leftGame, setLeftGame] = React.useState(() =>
    restoredRef.current ? null : readLeftGame(),
  );
  // Set once it is certain that there is no game to show: a reload with nothing to continue, or
  // a save that was never filled in.
  const [nothingToContinue, setNothingToContinue] = React.useState(false);

  // After a reload the last game continues. If that was a season game, no save replaces it.
  const [seasonGameLeft] = React.useState(() =>
    restoredRef.current || leftGame !== null ? null : lastSeasonGameId(),
  );
  React.useEffect(() => {
    if (restoredRef.current) return;
    // It carries all it needs, and may be ahead of its save or not have one yet.
    if (leftGame?.engineGame) {
      restoredRef.current = true;
      setRxAutoSave(leftGame);
      return;
    }
    let cancelled = false;
    const progress = seasonGameLeft === null ? null : readSeasonGameProgress(seasonGameLeft);
    const findGame = async (): Promise<ResumableGame | "saved" | null> => {
      if (seasonGameLeft === null) {
        const all = await SaveStore.listSaves();
        return all.some((save) => canResume(save) || save.id === leftGame?.id) ? "saved" : null;
      }
      const open = progress !== null && (await isSeasonGameOpen(progress.setup.seasonGameId));
      return open ? withId(progress) : null;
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

  const [notOpened, setNotOpened] = React.useState<{
    why: NotOpened;
    name?: string;
    isLeagueGame: boolean;
  } | null>(null);

  /** Counts the games that were put on screen, because moving an old one takes a moment. */
  const shownRef = React.useRef(0);
  const isMountedRef = React.useRef(false);
  React.useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);
  /** Whether it is a game of the old engine that goes on on the new one. */
  const isMoved = React.useCallback(
    (save: ResumableGame) => !save.onNewEngine && !save.engineGame && newEngine !== null,
    [newEngine],
  );

  /**
   * Puts a saved game on screen, with the settings it was saved with. A game on the new engine has
   * to be read first, so that one follows a moment later.
   *
   * @returns Whether it is on screen.
   */
  const showSave = React.useCallback(
    (save: ResumableGame): boolean | Promise<boolean> => {
      const turn = ++shownRef.current;
      const show = (game: ResumableGame, setup: GameSaveSetup, gameOver: boolean) => {
        setStrategy(setup.strategy);
        setLeagueTeam(setup.seasonGameId == null ? undefined : setup.managedTeam);
        setManagedTeam(setup.managedTeam ?? 0);
        setManagerMode(setup.managerMode && setup.managedTeam !== null);
        maybeShowStealClampToast(setup.decisionValues, setShowStealClampToast);
        setDecisionValues(
          setup.decisionValues != null
            ? sanitizeManagerDecisionValues(setup.decisionValues)
            : getDefaultDecisionValues(),
        );
        // On the new engine a season game's id is no save: its result goes to the season.
        const isKeptLeagueGame = Boolean(
          setup.seasonGameId && (game.onNewEngine || game.engineGame),
        );
        rxSaveIdRef.current = isKeptLeagueGame ? null : game.id || null;
        seasonGameIdRef.current = setup.seasonGameId;
        // If its result was counted already, history sync must not do it again.
        setWasAlreadyFinalOnLoad(gameOver);
        setContinued(true);
        setNotOpened(null);
        setGameActive(true);
        onGameSessionStarted?.();
      };

      const showNotOpened = (game: ResumableGame, why: NotOpened): false => {
        if (why === "missing" && game === leftGame) {
          // This tab's last game was deleted since, so the next best save goes on.
          forgetLeftGame();
          restoredRef.current = false;
          setLeftGame(null);
          return false;
        }
        // A game that is open in another tab is safe there.
        if (why !== "elsewhere") reportSaveFailed("open", why === "no engine" ? "no_engine" : why);
        setNotOpened({ why, name: game.name, isLeagueGame: Boolean(game.setup.seasonGameId) });
        setNothingToContinue(true);
        return false;
      };

      const openOnNewEngine = (game: ResumableGame): Promise<boolean> =>
        openNewGame(game, setAsideGameBeingSaved).then((opened) => {
          if (!opened) return false;
          if (!opened.ok) return showNotOpened(game, opened.why);
          // What is left there belongs to the game before.
          actionBufferRef.current.length = 0;
          reinitSeed(opened.labels.seed);
          const { setup } = opened.labels;
          // A league game goes on managed or watched as was chosen now, whatever its record says.
          const { managedTeam: chosenTeam, managerMode: chosenMode } = save.setup;
          const chosen = { managedTeam: chosenTeam, managerMode: chosenMode };
          show(
            game,
            setup.seasonGameId ? { ...setup, ...chosen } : setup,
            opened.game.view.gameOver && opened.settled,
          );
          return true;
        });
      if (save.onNewEngine || save.engineGame) return openOnNewEngine(save);

      const { stateSnapshot: snap } = save;
      if (!snap) return false;
      const openOnOldEngine = (): boolean => {
        if (snap.rngState !== null) {
          restoreSeed(save.seed);
          restoreRng(snap.rngState);
        } else {
          reinitSeed(save.seed);
        }
        dispatch({
          type: "restore_game",
          payload: {
            ...withTimeOfDay(snap.state, save),
            teamLabels: resolveRestoreLabels(snap.state, customTeams),
            gameInstanceId: resolveInstanceId(save, snap.state),
          },
        });
        show(save, save.setup, snap.state.gameOver === true);
        return true;
      };
      if (!isMoved(save)) return openOnOldEngine();
      return newEngine!
        .carryOver(save)
        .catch((err: unknown) => {
          if (err instanceof SaveIsGone) return "gone" as const;
          appLog.error("GameInner: could not move the game to the new engine", err);
          return null;
        })
        .then((moved) => {
          // Another game was opened meanwhile, or the page was left.
          if (turn !== shownRef.current || !isMountedRef.current) return false;
          if (moved === "gone") return showNotOpened(save, "missing");
          if (moved) return openOnNewEngine(moved);
          if (gameBeingSavedRef.current || currentKeeper()) leaveGameBeingSaved();
          if (!save.setup.seasonGameId) keepAsLeagueCopy(save);
          return openOnOldEngine();
        });
    },
    [
      dispatch,
      actionBufferRef,
      newEngine,
      isMoved,
      currentKeeper,
      leaveGameBeingSaved,
      openNewGame,
      setAsideGameBeingSaved,
      leftGame,
      customTeams,
      setStrategy,
      setManagedTeam,
      setManagerMode,
      setDecisionValues,
      onGameSessionStarted,
    ],
  );

  // Restore state from the RxDB save as soon as it is loaded and auto-activate the session.
  // Guard against double-dispatch if customTeams updates after the initial restore.
  const prevRxAutoSaveRef = React.useRef<ResumableGame | null>(null);
  React.useEffect(() => {
    if (!rxAutoSave || rxAutoSave === prevRxAutoSaveRef.current) return;
    if (customTeamsLoading) return; // defer until custom teams are loaded
    prevRxAutoSaveRef.current = rxAutoSave;
    void showSave(rxAutoSave);
  }, [rxAutoSave, customTeamsLoading, showSave]);

  // The old engine only plays where the new one could not be loaded, or can't play these teams.
  // So who saves a game, and what to report, is known once it has started.
  const saveStartedRef = React.useRef<((isNew: boolean) => void) | null>(null);
  const reportStartedRef = React.useRef<((isNewEngine: boolean) => void) | null>(null);
  React.useEffect(() => {
    const save = saveStartedRef.current;
    const report = reportStartedRef.current;
    saveStartedRef.current = null;
    reportStartedRef.current = null;
    save?.(isNewEngineGame);
    report?.(isNewEngineGame);
    // One start at a time: the key changes together with the game.
  }, [gameKey, isNewEngineGame]);
  const unsaved = useUnsaved();
  // The game's own save is made anew every time, so an open that failed counts too.
  const wasErased = unsaved.includes("erased");
  const storeAgain = () => {
    if (!gameActive || seasonGameIdRef.current) return;
    if (isNewEngineGame) return void newGameKeeper.saveNow();
    const saveId = rxSaveIdRef.current;
    if (!saveId) return;
    const { pitchKey, summary } = captureProgress();
    const [away, home] = summary.stateSnapshot.state.teamLabels;
    const about = { name: `${away} vs ${home}`, seed: currentSeedStr() };
    keepTrying(
      `save ${saveId}`,
      () => SaveStore.storeAgain(saveId, about, pitchKey, summary),
      () => false,
    ).catch((err: unknown) => {
      appLog.error("GameInner: could not store the game again", err);
    });
  };
  const storeAgainRef = React.useRef(storeAgain);
  storeAgainRef.current = storeAgain;
  // Everything else is gone for good, but the game on screen is still here.
  React.useEffect(() => {
    if (wasErased) storeAgainRef.current();
  }, [wasErased]);
  const gameUnsaved = gameActive && (unsaved.includes("game") || unsaved.includes("open"));
  useWarnBeforeLeaving((newGameKeeper.notSaved !== null && !gameOver) || gameUnsaved);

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
      managers,
      timeOfDay,
    } = start;
    const onNewEngine = newEngine !== null;
    shownRef.current++;
    leaveGameBeingSaved();
    markOtherGameStarted();
    setNotOpened(null);
    // What couldn't be saved of the game before says nothing about this one.
    dismissUnsaved("game");
    // A fresh game is never "already final".
    setWasAlreadyFinalOnLoad(false);
    setContinued(false);
    // Exhibition games (no seasonGameId) always allow manager mode, for either team.
    // League games allow it for the player's own team only, and not at all when just watched.
    setLeagueTeam(seasonGameId == null ? undefined : managedTeam);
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
          managers,
          timeOfDay,
          gameInstanceId,
        }),
        ...(onNewEngine && { newEngineSeed: getSeed() ?? 0 }),
      },
    });
    // Until its own save is there, nothing may be written to an older one.
    if (onNewEngine) rxSaveIdRef.current = null;

    dispatchLog({
      type: "log",
      payload: describeConditions(weatherForSeed(peekSeed()), timeOfDay),
    });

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
      const gameSetup = {
        homeTeamId: homeTeam,
        awayTeamId: awayTeam,
        seed: currentSeedStr(),
        setup,
      };
      const meta = { id: saveId, name: `${awayTeamLabel} vs ${homeTeamLabel}` };
      keepTrying(
        `save ${saveId}`,
        () => createSave(gameSetup, meta),
        () => !beingSaved.leftAt,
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
    const isSave = !pendingGameSetup?.disableSave;
    if (isSave || seasonGameId) {
      if (onNewEngine) {
        saveStartedRef.current = (isNew) => {
          if (!isNew) return isSave ? saveNewGame() : undefined;
          rxSaveIdRef.current = seasonGameId ? null : gameInstanceId;
          newGameKeeper.begin({
            name: `${awayTeamLabel} vs ${homeTeamLabel}`,
            seed: currentSeedStr(),
            createdAt: Date.now(),
            seasonGameId,
          });
        };
      } else if (isSave) saveNewGame();
    }

    setGameActive(true);
    reportStartedRef.current = (isNewEngine) =>
      reportGameStarted({ managed: managedTeam !== null, view: gameView, isNewEngine });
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
    setLeagueTeam(undefined);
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
      setRxAutoSave(withId({ ...kept, setup }));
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
    if (customTeamsLoading) return; // Once they are there it would be opened again.
    prevPendingLoad.current = pendingLoadSave;

    if (!pendingLoadSave.stateSnapshot) {
      // No snapshot available — clear the pending state but don't restore.
      reportSaveFailed("open", "damaged");
      setNothingToContinue(true);
      onConsumePendingLoad?.();
      return;
    }
    leaveGameBeingSaved();
    markOtherGameStarted();
    if (!isMoved(pendingLoadSave)) keepAsLeagueCopy(pendingLoadSave);
    void showSave(pendingLoadSave);
    onConsumePendingLoad?.();
  }, [
    pendingLoadSave,
    customTeamsLoading,
    showSave,
    isMoved,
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
    (slot: SaveRecord): boolean | Promise<boolean> => {
      if (!slot.stateSnapshot) return false;

      // Prevent the auto-resume effect from re-running while we restore.
      restoredRef.current = true;
      if (slot.onNewEngine || isMoved(slot)) {
        // Until it is open, the game on screen goes on and stays saved.
        return Promise.resolve(showSave(slot)).then((isShown) => {
          if (isShown) markOtherGameStarted();
          return isShown;
        });
      }
      leaveGameBeingSaved();
      markOtherGameStarted();
      keepAsLeagueCopy(slot);
      return showSave(slot);
    },
    [showSave, isMoved, leaveGameBeingSaved],
  );

  const noGame = nothingToContinue && !gameActive;
  const alsoUnsaved = unsaved.filter((kind) => kind !== "game" && kind !== "open");

  const details = (
    <>
      <TeamTabBar teams={teams} activeTeam={activeTeam} onSelect={setActiveTeam} />
      <PlayerStatsPanel activeTeam={activeTeam} />
      <PlayByPlay />
      <UmpireCrew />
    </>
  );

  return (
    <PresentationProvider active={inBroadcast} instant={broadcastSettings.pacing === "instant"}>
      <GameMomentTeller game={gameActive ? "playing" : nothingToContinue ? "none" : "opening"} />
      {notOpened && (
        <GameNote
          variant="warn"
          // With another game on screen, "this game" would be that one.
          title={gameActive ? `"${notOpened.name}" wasn't opened` : NOT_OPENED[notOpened.why].title}
          action={
            gameActive && (
              <ActionBtn type="button" onClick={() => setNotOpened(null)}>
                OK
              </ActionBtn>
            )
          }
        >
          {gameActive && `${NOT_OPENED[notOpened.why].title}. `}
          {(notOpened.isLeagueGame && leagueGameText(notOpened.why)) ||
            NOT_OPENED[notOpened.why].text}
        </GameNote>
      )}
      {unsaved.length > 0 && (
        <GameNote
          variant="warn"
          title={gameUnsaved ? "This game isn't being saved" : unsavedTitle(unsaved)}
          action={
            <ActionBtn type="button" onClick={() => setFreeSpaceOpen(true)}>
              Free up space
            </ActionBtn>
          }
        >
          {gameUnsaved &&
            "This device is out of space. BlipIt keeps trying to save. If you leave before it can, you may lose this game."}{" "}
          {unsavedText(gameUnsaved ? alsoUnsaved : unsaved)}
        </GameNote>
      )}
      {isNewEngineGame && newGameKeeper.notSaved === "failed" && unsaved.length === 0 && (
        <GameNote variant="warn" title="This game isn't being saved">
          You can play on. This device may be out of space.
        </GameNote>
      )}
      {isNewEngineGame && newGameKeeper.notSaved === "deleted" && (
        <GameNote variant="info" title="This game's save was deleted">
          You can play on. To keep the game, choose &quot;Save current game&quot; under Saves.
        </GameNote>
      )}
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
        {/* 3D has its own, because in full screen only the picture is there. */}
        {!inBroadcast && <PlayAnnouncer />}
        <SaveNewGameContext.Provider value={newGameKeeper.saveNow}>
          <GameControls
            key={gameKey}
            onNewGame={handleNewGame}
            gameStarted={gameActive}
            onLoadSave={handleModalLoad}
            onBackToHome={onBackToHome}
            isCommitting={isCommitting}
            managerModeAllowed={leagueTeam !== null}
            leagueTeam={leagueTeam ?? undefined}
            view={gameView}
            onViewChange={handleViewChange}
            broadcastProblem={broadcastProblem}
            broadcastFailure={broadcastFailure}
            onBroadcastUnavailable={setBroadcastFailure}
          />
        </SaveNewGameContext.Provider>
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
            {inBroadcast ? (
              <Fold
                label="Stats and play-by-play"
                open={detailsOpen}
                onOpenChange={setDetailsOpen}
                data-testid="game-details"
              >
                <LineScore tableOnly />
                {details}
              </Fold>
            ) : (
              details
            )}
          </LogPanel>
        </GameBody>
      </GameDiv>
    </PresentationProvider>
  );
};

export default GameInner;
