import * as React from "react";

import type { BroadcastPacing } from "@feat/gameplay/broadcast/model/pacing";
import type { ViewMode } from "@feat/gameplay/broadcast/ui/preferences";
import type { PitchingRole } from "@feat/gameplay/components/SubstitutionPanel";
import { ContextValue, Strategy, useGameContext } from "@feat/gameplay/context/index";
import type { ManagerDecisionValues } from "@feat/gameplay/context/managerDecisionValues";
import {
  getDefaultDecisionValues,
  sanitizeManagerDecisionValues,
} from "@feat/gameplay/context/managerDecisionValues";
import { useAutoPlayScheduler } from "@feat/gameplay/hooks/useAutoPlayScheduler";
import { useGameAudio } from "@feat/gameplay/hooks/useGameAudio";
import { useGameCommentary } from "@feat/gameplay/hooks/useGameCommentary";
import { ManagerSession } from "@feat/gameplay/hooks/useManagerSession";
import { useManagerSettings } from "@feat/gameplay/hooks/useManagerSettings";
import { usePitchDispatch } from "@feat/gameplay/hooks/usePitchDispatch";
import { usePlayerControls } from "@feat/gameplay/hooks/usePlayerControls";
import { useWakeLock } from "@feat/gameplay/hooks/useWakeLock";
import { callTradition, setAlertVolume } from "@feat/gameplay/utils/announce";
import { useTeamWithRoster } from "@shared/hooks/useTeamWithRoster";
import { useLocalStorage } from "usehooks-ts";

import {
  BROADCAST_SPEED_STEPS,
  SPEED_BROADCAST_NORMAL,
  SPEED_FAST,
  SPEED_INSTANT,
  SPEED_NORMAL,
  SPEED_SLOW,
} from "./constants";
import { VALID_STRATEGIES } from "./managerSettings";

const VALID_SPEEDS = [SPEED_SLOW, SPEED_NORMAL, SPEED_FAST, SPEED_INSTANT];

/** Wires all game-controls hooks and localStorage state into a single value. */
export const useGameControls = ({
  gameStarted = false,
  managerModeAllowed = true,
  fieldViewMode = "classic",
  broadcastPacing,
  managing = false,
  muted = false,
}: {
  gameStarted?: boolean;
  managerModeAllowed?: boolean;
  fieldViewMode?: ViewMode;
  broadcastPacing?: BroadcastPacing;
  managing?: boolean;
  muted?: boolean;
} = {}) => {
  const { dispatch, dispatchLog, log: _log, ...currentState }: ContextValue = useGameContext();
  const { pendingDecision, teams, inning, atBat, gameOver } = currentState;

  const [classicSpeed, setClassicSpeed] = useLocalStorage("speed", SPEED_NORMAL);
  const [broadcastSpeed, setBroadcastSpeed] = useLocalStorage(
    "broadcastSpeed",
    SPEED_BROADCAST_NORMAL,
  );
  const inBroadcast = fieldViewMode === "broadcast";
  const setSpeed = inBroadcast ? setBroadcastSpeed : setClassicSpeed;
  const [announcementVolume, setAnnouncementVolumeState] = useLocalStorage("announcementVolume", 1);
  const [alertVolume, setAlertVolumeState] = useLocalStorage("alertVolume", 1);
  const session = React.useContext(ManagerSession);
  const standalone = useManagerSettings();
  const settings = session?.settings ?? standalone;
  const [managerMode, setManagerMode] = settings.mode;
  const [strategy, setStrategy] = settings.strategy;
  const [managedTeam, setManagedTeam] = settings.team;
  const [rawDecisionValues, setRawDecisionValues] = settings.decisions;
  // paused is session-only — no persistence needed. useState is guaranteed
  // reactive; useLocalStorage was unreliable here due to useSyncExternalStore
  // emitter timing in usehooks-ts v3.
  const [paused, setPaused] = React.useState(false);
  const [currentSaveId, setCurrentSaveId] = React.useState<string | null>(null);

  // Sanitize values read from localStorage — invalid entries are coerced to safe defaults
  // and immediately written back so the bad value is evicted on first render.
  const safeStrategy: Strategy = VALID_STRATEGIES.includes(strategy) ? strategy : "balanced";
  const safeManagedTeam: 0 | 1 = managedTeam === 0 || managedTeam === 1 ? managedTeam : 0;
  const safeSpeed = inBroadcast
    ? (BROADCAST_SPEED_STEPS as readonly number[]).includes(broadcastSpeed)
      ? broadcastSpeed
      : SPEED_BROADCAST_NORMAL
    : VALID_SPEEDS.includes(classicSpeed)
      ? classicSpeed
      : SPEED_NORMAL;
  const safeManagerMode = managerModeAllowed && managerMode === true;
  const safeAnnouncementVolume =
    typeof announcementVolume === "number" && announcementVolume >= 0 && announcementVolume <= 1
      ? announcementVolume
      : 1;
  const safeAlertVolume =
    typeof alertVolume === "number" && alertVolume >= 0 && alertVolume <= 1 ? alertVolume : 1;
  // A floating player's master mute leaves each saved fader untouched.
  const speechVolume = muted ? 0 : safeAnnouncementVolume;
  const decisionValues: ManagerDecisionValues = sanitizeManagerDecisionValues(
    rawDecisionValues ?? {},
  );

  // Write back corrected values so localStorage self-heals on first bad render.
  React.useEffect(() => {
    if (!VALID_STRATEGIES.includes(strategy)) setStrategy("balanced");
    if (managedTeam !== 0 && managedTeam !== 1) setManagedTeam(0);
    if (!VALID_SPEEDS.includes(classicSpeed)) setClassicSpeed(SPEED_NORMAL);
    if (!(BROADCAST_SPEED_STEPS as readonly number[]).includes(broadcastSpeed))
      setBroadcastSpeed(SPEED_BROADCAST_NORMAL);
    if (typeof managerMode !== "boolean") setManagerMode(false);
    if (typeof announcementVolume !== "number" || announcementVolume < 0 || announcementVolume > 1)
      setAnnouncementVolumeState(1);
    if (typeof alertVolume !== "number" || alertVolume < 0 || alertVolume > 1)
      setAlertVolumeState(1);
    // Evict corrupt/partial decisionValues so localStorage stays consistent with
    // the sanitized object — same self-heal pattern as the other settings above.
    if (
      rawDecisionValues == null ||
      JSON.stringify(rawDecisionValues) !== JSON.stringify(decisionValues)
    ) {
      setRawDecisionValues(decisionValues);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Reset pause when the game ends so the next game always starts playing.
  React.useEffect(() => {
    if (gameOver) setPaused(false);
  }, [gameOver]);

  const skipDecision = session?.skipDecision ?? false;

  const awayTeamDoc = useTeamWithRoster(teams[0]);
  const homeTeamDoc = useTeamWithRoster(teams[1]);

  // Derive pitcher roles for both teams — fetched directly from DB by team ID.
  // Used by the AI manager to respect SP/RP role restrictions when making pitching changes.
  const allTeamPitcherRoles = React.useMemo((): [
    Record<string, PitchingRole>,
    Record<string, PitchingRole>,
  ] => {
    return [awayTeamDoc, homeTeamDoc].map((doc) => {
      if (!doc) return {};
      const roles: Record<string, PitchingRole> = {};
      for (const p of doc.roster.pitchers) {
        if (p.pitchingRole) roles[p.id] = p.pitchingRole;
      }
      return roles;
    }) as [Record<string, PitchingRole>, Record<string, PitchingRole>];
  }, [awayTeamDoc, homeTeamDoc]);

  // All animated 3D speeds wait for the result frame before playing a call.
  // Only Slow and Realistic also wait for playback before the next pitch.
  const outcomePacing = inBroadcast ? broadcastPacing : undefined;
  useGameAudio(inning, atBat, gameOver, dispatchLog, outcomePacing, broadcastPacing);

  const handlePitch = usePitchDispatch({
    dispatch,
    currentState,
    managerMode: safeManagerMode,
    strategy: safeStrategy,
    managedTeam: safeManagedTeam,
    skipDecision,
    dispatchLog,
    allTeamPitcherRoles,
    decisionValues,
  });

  useAutoPlayScheduler({
    gameStarted,
    pendingDecision,
    managerMode: safeManagerMode,
    gameOver,
    muted: speechVolume === 0,
    speed: safeSpeed,
    presentationPacing: safeSpeed >= SPEED_BROADCAST_NORMAL ? outcomePacing : undefined,
    classicMusicRemaining: inBroadcast ? undefined : broadcastPacing?.classicMusicRemaining,
    paused: paused || managing,
    handlePitch,
    inning,
    atBat,
  });

  useWakeLock(gameStarted && !gameOver);

  useGameCommentary({
    presentationPacing: outcomePacing,
    speed: safeSpeed,
    paused: paused || (safeManagerMode && pendingDecision !== null),
    volume: speechVolume,
    gameStarted,
    awayTeamDoc,
    homeTeamDoc,
  });
  // 3D owns its establishing shot. Classic gives the same booth a short
  // preroll inside the existing speech gate, without touching the simulator.
  const opened = React.useRef<string | undefined>(undefined);
  const { gameInstanceId, pitchKey } = currentState;
  React.useEffect(() => {
    if (
      !gameStarted ||
      !gameInstanceId ||
      pitchKey !== 0 ||
      inning !== 1 ||
      atBat !== 0 ||
      opened.current === gameInstanceId ||
      gameOver ||
      paused ||
      pendingDecision ||
      !speechVolume ||
      safeSpeed <= SPEED_FAST
    )
      return;
    if (inBroadcast) {
      opened.current = gameInstanceId;
      return;
    }
    const timer = setTimeout(() => {
      opened.current = gameInstanceId;
      callTradition("pregame", true);
    }, 400);
    return () => clearTimeout(timer);
  }, [
    gameStarted,
    gameInstanceId,
    pitchKey,
    inning,
    atBat,
    gameOver,
    paused,
    pendingDecision,
    speechVolume,
    safeSpeed,
    inBroadcast,
  ]);
  React.useEffect(() => {
    setAlertVolume(muted ? 0 : safeAlertVolume);
  }, [safeAlertVolume, muted]);

  const playerControls = usePlayerControls({
    setManagerMode,
    announcementVolume: safeAnnouncementVolume,
    setAnnouncementVolumeState,
    alertVolume: safeAlertVolume,
    setAlertVolumeState,
  });

  const setDecisionValues = React.useCallback(
    (values: ManagerDecisionValues) => {
      setRawDecisionValues(sanitizeManagerDecisionValues(values));
    },
    [setRawDecisionValues],
  );

  const resetDecisionValues = React.useCallback(() => {
    setRawDecisionValues(getDefaultDecisionValues());
  }, [setRawDecisionValues]);

  return {
    dispatch,
    speed: safeSpeed,
    setSpeed,
    paused,
    setPaused,
    announcementVolume: safeAnnouncementVolume,
    alertVolume: safeAlertVolume,
    managerMode: safeManagerMode,
    setManagerMode,
    strategy: safeStrategy,
    setStrategy,
    managedTeam: safeManagedTeam,
    setManagedTeam,
    decisionValues,
    setDecisionValues,
    resetDecisionValues,
    teams,
    gameOver,
    handlePitch,
    pendingDecision,
    currentSaveId,
    setCurrentSaveId,
    ...playerControls,
  };
};
