import * as React from "react";
import { createPortal } from "react-dom";

import { resolveTeamLabel } from "@feat/customTeams/adapters/customTeamAdapter";
import type { BroadcastPacer } from "@feat/gameplay/broadcast/model/pacing";
import type { PlaybackState, ViewMode } from "@feat/gameplay/broadcast/ui/preferences";
import { Strategy } from "@feat/gameplay/context/index";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";

import type { SaveRecord } from "@storage/types";

import {
  BROADCAST_SPEED_STEP_LABELS,
  BROADCAST_SPEED_STEPS,
  SPEED_STEP_LABELS,
  SPEED_STEPS,
} from "./constants";
import ManagerDecisionValuesPanel from "./ManagerDecisionValuesPanel";
import ManagerModeControls from "./ManagerModeControls";
import {
  AutoPlayGroup,
  Button,
  Controls,
  HelpButton,
  ManagerDrawer,
  PausePlayButton,
  SpeedLabel,
  SpeedRow,
  SpeedSlider,
  ToggleLabel,
} from "./styles";
import { useGameControls } from "./useGameControls";
import VolumeControls from "./VolumeControls";

const DecisionPanel = React.lazy(() => import("@feat/gameplay/components/DecisionPanel"));
const InstructionsModal = React.lazy(() => import("@feat/help/components/InstructionsModal"));
const SavesModal = React.lazy(() => import("@feat/saves/components/SavesModal"));

type Props = {
  onNewGame?: () => void;
  gameStarted?: boolean;
  onLoadSave?: (slot: SaveRecord) => void;
  /** Routes back to the Home screen. When provided a "← Home" button is shown. */
  onBackToHome?: () => void;
  /** When true, shows a disabled "Saving…" button instead of "New Game". */
  isCommitting?: boolean;
  /** When false, manager controls are hidden and cannot be enabled (spectator/watch sessions). */
  managerModeAllowed?: boolean;
  /** Read-only playback settings for presentation (never controls simulation). */
  onPlaybackChange?: (playback: PlaybackState) => void;
  pauseRef?: React.Ref<(paused: boolean) => void>;
  muted?: boolean;
  fullscreenControls?: HTMLDivElement | null;
  managerHost?: HTMLDivElement | null;
  fieldViewMode?: ViewMode;
  broadcastPacing?: BroadcastPacer;
  presentationGameOver?: boolean;
};

const alwaysReady = () => true;
const noUpdates = () => () => {};

function NextPitch({
  pacer,
  onPitch,
  blocked,
  compact,
}: {
  pacer?: BroadcastPacer;
  compact?: boolean;
  onPitch: () => void;
  blocked: boolean;
}) {
  const ready = React.useSyncExternalStore(
    pacer?.subscribeStep ?? noUpdates,
    pacer?.canAdvance ?? alwaysReady,
  );
  if (compact && (blocked || !ready)) return null;
  return (
    <Button type="button" data-testid="next-pitch" disabled={blocked || !ready} onClick={onPitch}>
      Next pitch
    </Button>
  );
}

const GameControls: React.FunctionComponent<Props> = ({
  onNewGame,
  gameStarted = false,
  onLoadSave,
  onBackToHome,
  isCommitting = false,
  managerModeAllowed = true,
  onPlaybackChange,
  pauseRef,
  muted,
  fullscreenControls,
  managerHost,
  fieldViewMode = "classic",
  broadcastPacing,
  presentationGameOver,
}) => {
  const [showDugout, setShowDugout] = React.useState(false);
  const [substituting, setSubstituting] = React.useState(false);
  const dugoutOpen = Boolean(managerHost && showDugout);
  const managing = dugoutOpen || substituting;
  const {
    speed,
    setSpeed,
    paused,
    setPaused,
    announcementVolume,
    alertVolume,
    managerMode,
    strategy,
    setStrategy,
    managedTeam,
    setManagedTeam,
    decisionValues,
    setDecisionValues,
    resetDecisionValues,
    teams,
    gameOver,
    handlePitch,
    pendingDecision,
    notifPermission,
    handleManagerModeChange,
    handleRequestNotifPermission,
    handleAnnouncementVolumeChange,
    handleAlertVolumeChange,
    handleToggleAnnouncementMute,
    handleToggleAlertMute,
    currentSaveId,
    setCurrentSaveId,
  } = useGameControls({
    gameStarted,
    managerModeAllowed,
    fieldViewMode,
    broadcastPacing,
    managing,
    muted,
  });

  React.useImperativeHandle(pauseRef, () => setPaused, [setPaused]);

  React.useLayoutEffect(() => {
    onPlaybackChange?.({ speed, paused });
  }, [speed, paused, onPlaybackChange]);

  const displayedGameOver = presentationGameOver ?? gameOver;
  // Native fullscreen makes siblings of the viewport inert. Move the same
  // controls into it so both layouts always use the same dispatch and gate.
  const pauseButton = gameStarted && !displayedGameOver && (
    <PausePlayButton
      onClick={() => setPaused(!paused)}
      aria-label={paused ? "Resume game" : "Pause game"}
      data-testid="pause-play-button"
      title={paused ? "Resume" : "Pause"}
    >
      {paused ? "▶" : "⏸"}
    </PausePlayButton>
  );
  const nextPitch = paused && gameStarted && !displayedGameOver && (
    <NextPitch
      pacer={fieldViewMode === "broadcast" ? broadcastPacing : undefined}
      blocked={managing || gameOver || (managerMode && Boolean(pendingDecision))}
      compact={Boolean(fullscreenControls)}
      onPitch={handlePitch}
    />
  );
  const { teams: customTeamDocs } = useCustomTeams();
  // Resolve display labels for raw game-state team IDs (e.g. `ct_...` -> team name)
  const resolvedTeamLabels: [string, string] = [
    resolveTeamLabel(teams[0], customTeamDocs),
    resolveTeamLabel(teams[1], customTeamDocs),
  ];
  const speedSteps = fieldViewMode === "broadcast" ? BROADCAST_SPEED_STEPS : SPEED_STEPS;
  const speedLabels =
    fieldViewMode === "broadcast" ? BROADCAST_SPEED_STEP_LABELS : SPEED_STEP_LABELS;
  const speedIndex = Math.max(0, (speedSteps as readonly number[]).indexOf(speed));

  // Auto-pause the simulation while the Decision Tuning bottom-sheet is open
  // on mobile (where it covers the field and the pause button), then restore
  // the prior pause state on close. On desktop the panel is small and inline,
  // so we leave the sim running.
  const pausedBeforePanelRef = React.useRef<boolean | null>(null);
  const handleDecisionPanelOpenChange = React.useCallback(
    (open: boolean) => {
      const isMobile =
        typeof window !== "undefined" &&
        typeof window.matchMedia === "function" &&
        window.matchMedia("(max-width: 768px)").matches;
      if (open) {
        if (!isMobile) return;
        if (pausedBeforePanelRef.current === null) {
          pausedBeforePanelRef.current = paused;
          if (!paused) setPaused(true);
        }
      } else if (pausedBeforePanelRef.current !== null) {
        // Rotation can move the sheet past the mobile breakpoint before close.
        const prior = pausedBeforePanelRef.current;
        pausedBeforePanelRef.current = null;
        if (paused !== prior) setPaused(prior);
      }
    },
    [paused, setPaused],
  );

  const waiting = Boolean(managerMode && pendingDecision);
  const canManage =
    gameStarted && managerModeAllowed && !displayedGameOver && (!waiting || !!fullscreenControls);
  React.useEffect(() => {
    if (!managerHost || !canManage) setShowDugout(false);
  }, [managerHost, canManage]);
  const toggle = React.useRef<HTMLButtonElement>(null);
  React.useLayoutEffect(() => {
    if (waiting && dugoutOpen) toggle.current?.focus();
  }, [waiting, dugoutOpen]);
  const manageButton = (
    <Button
      ref={toggle}
      type="button"
      aria-expanded={dugoutOpen}
      data-testid="broadcast-manage"
      onClick={() => setShowDugout((open) => !open)}
    >
      {dugoutOpen ? (waiting ? "Back to decision" : "Back to field") : "Manage"}
    </Button>
  );
  const managerTools = (
    <>
      {gameStarted && managerModeAllowed && (
        <ManagerModeControls
          managerMode={managerMode}
          choosing={waiting}
          onSubstitutionChange={setSubstituting}
          onSubstituted={() => setShowDugout(false)}
          strategy={strategy}
          managedTeam={managedTeam}
          teams={resolvedTeamLabels}
          notifPermission={notifPermission}
          gameStarted={gameStarted}
          gameOver={displayedGameOver}
          onManagerModeChange={handleManagerModeChange}
          onStrategyChange={(e) => setStrategy(e.target.value as Strategy)}
          onManagedTeamChange={(e) => {
            if (!waiting) setManagedTeam(Number(e.target.value) === 1 ? 1 : 0);
          }}
          onRequestNotifPermission={handleRequestNotifPermission}
        />
      )}
      {gameStarted && (
        <ManagerDecisionValuesPanel
          spectatorMode={!managerModeAllowed}
          values={decisionValues}
          onChange={setDecisionValues}
          onReset={resetDecisionValues}
          onOpenChange={handleDecisionPanelOpenChange}
        />
      )}
    </>
  );

  return (
    <>
      {managerHost &&
        canManage &&
        (managerMode || fullscreenControls) &&
        (!waiting || dugoutOpen) &&
        createPortal(
          <ManagerDrawer $open={dugoutOpen}>
            {manageButton}
            {dugoutOpen && managerTools}
          </ManagerDrawer>,
          managerHost,
        )}
      <Controls>
        {onBackToHome && (
          <Button
            $variant="home"
            onClick={onBackToHome}
            disabled={isCommitting}
            data-testid="back-to-home-button"
          >
            ← Home
          </Button>
        )}
        {displayedGameOver &&
          onNewGame &&
          (isCommitting ? (
            <Button $variant="new" disabled data-testid="new-game-button">
              Saving…
            </Button>
          ) : (
            <Button $variant="new" onClick={onNewGame} data-testid="new-game-button">
              New Game
            </Button>
          ))}
        <React.Suspense
          fallback={
            <Button $variant="saves" disabled aria-label="Open saves panel">
              💾 Saves
            </Button>
          }
        >
          <SavesModal
            strategy={strategy}
            managedTeam={managedTeam}
            managerMode={managerMode}
            decisionValues={decisionValues}
            currentSaveId={currentSaveId}
            onSaveIdChange={setCurrentSaveId}
            onLoadSave={onLoadSave}
            gameStarted={gameStarted}
          />
        </React.Suspense>
        <React.Suspense
          fallback={
            <HelpButton disabled aria-label="How to play">
              ?
            </HelpButton>
          }
        >
          <InstructionsModal />
        </React.Suspense>
        <AutoPlayGroup>
          <SpeedRow>
            {fullscreenControls
              ? createPortal(
                  <>
                    {pauseButton}
                    {nextPitch}
                  </>,
                  fullscreenControls,
                )
              : pauseButton}
            <ToggleLabel>
              Speed
              <SpeedSlider
                type="range"
                min={0}
                max={speedSteps.length - 1}
                step={1}
                value={speedIndex}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                  const idx = Math.min(
                    speedSteps.length - 1,
                    Math.max(0, parseInt(e.target.value, 10)),
                  );
                  setSpeed(speedSteps[idx]);
                }}
                aria-label="Game speed"
                aria-valuetext={speedLabels[speedIndex]}
                data-testid="speed-slider"
              />
              <SpeedLabel>{speedLabels[speedIndex]}</SpeedLabel>
            </ToggleLabel>
          </SpeedRow>
          {!fullscreenControls && nextPitch}
          <VolumeControls
            announcementVolume={announcementVolume}
            alertVolume={alertVolume}
            onAnnouncementVolumeChange={handleAnnouncementVolumeChange}
            onAlertVolumeChange={handleAlertVolumeChange}
            onToggleAnnouncementMute={handleToggleAnnouncementMute}
            onToggleAlertMute={handleToggleAlertMute}
          />
          {!dugoutOpen && managerTools}
        </AutoPlayGroup>
      </Controls>
      {gameStarted && managerMode && (
        <React.Suspense fallback={null}>
          <DecisionPanel
            strategy={strategy}
            host={managerHost}
            deferred={presentationGameOver !== undefined}
            managing={managing}
            manageButton={managerHost && canManage && fullscreenControls ? manageButton : null}
          />
        </React.Suspense>
      )}
    </>
  );
};

export default GameControls;
