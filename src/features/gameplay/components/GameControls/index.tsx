import * as React from "react";

import { resolveTeamLabel } from "@feat/customTeams/adapters/customTeamAdapter";
import { Strategy } from "@feat/gameplay/context/index";
import type { HelpLocation } from "@feat/help/content/types";
import { useCustomTeams } from "@shared/hooks/useCustomTeams";

import type { SaveRecord } from "@storage/types";

import { SPEED_STEP_LABELS, SPEED_STEPS } from "./constants";
import ManagerDecisionValuesPanel from "./ManagerDecisionValuesPanel";
import ManagerModeControls from "./ManagerModeControls";
import {
  AutoPlayGroup,
  Button,
  Controls,
  HelpButton,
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

/** The help section that explains the question on screen. */
const DECISION_HELP: HelpLocation = { topicId: "manager-mode", sectionId: "questions" };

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
};

const GameControls: React.FunctionComponent<Props> = ({
  onNewGame,
  gameStarted = false,
  onLoadSave,
  onBackToHome,
  isCommitting = false,
  managerModeAllowed = true,
}) => {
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
    notifPermission,
    handleManagerModeChange,
    handleRequestNotifPermission,
    handleAnnouncementVolumeChange,
    handleAlertVolumeChange,
    handleToggleAnnouncementMute,
    handleToggleAlertMute,
    currentSaveId,
    setCurrentSaveId,
    notifySaveLoaded,
    pendingDecision,
  } = useGameControls({ gameStarted });

  const handleLoadSave = (slot: SaveRecord) => {
    onLoadSave?.(slot);
    notifySaveLoaded();
  };

  const { teams: customTeamDocs } = useCustomTeams();
  // Resolve display labels for raw game-state team IDs (e.g. `ct_...` -> team name)
  const resolvedTeamLabels: [string, string] = [
    resolveTeamLabel(teams[0], customTeamDocs),
    resolveTeamLabel(teams[1], customTeamDocs),
  ];
  const speedIndex = Math.max(0, (SPEED_STEPS as readonly number[]).indexOf(speed));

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
      if (!isMobile) return;
      if (open) {
        if (pausedBeforePanelRef.current === null) {
          pausedBeforePanelRef.current = paused;
          if (!paused) setPaused(true);
        }
      } else if (pausedBeforePanelRef.current !== null) {
        const prior = pausedBeforePanelRef.current;
        pausedBeforePanelRef.current = null;
        if (paused !== prior) setPaused(prior);
      }
    },
    [paused, setPaused],
  );

  // The help covers the game on every screen size, so pause until it closes. That also holds the
  // countdown of a pending decision.
  const pausedBeforeHelpRef = React.useRef(false);
  const handleHelpOpenChange = (open: boolean) => {
    if (open) {
      pausedBeforeHelpRef.current = paused;
      setPaused(true);
    } else {
      setPaused(pausedBeforeHelpRef.current);
    }
  };

  return (
    <>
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
        {gameOver &&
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
            onLoadSave={onLoadSave && handleLoadSave}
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
          <InstructionsModal
            openAt={pendingDecision && managerMode ? DECISION_HELP : undefined}
            onOpenChange={handleHelpOpenChange}
          />
        </React.Suspense>
        <AutoPlayGroup>
          <SpeedRow>
            {gameStarted && !gameOver && (
              <PausePlayButton
                onClick={() => setPaused(!paused)}
                aria-label={paused ? "Resume game" : "Pause game"}
                data-testid="pause-play-button"
                title={paused ? "Resume" : "Pause"}
              >
                {paused ? "▶" : "⏸"}
              </PausePlayButton>
            )}
            <ToggleLabel>
              Speed
              <SpeedSlider
                type="range"
                min={0}
                max={SPEED_STEPS.length - 1}
                step={1}
                value={speedIndex}
                onChange={(e: React.ChangeEvent<HTMLInputElement>) => {
                  const idx = Math.min(
                    SPEED_STEPS.length - 1,
                    Math.max(0, parseInt(e.target.value, 10)),
                  );
                  setSpeed(SPEED_STEPS[idx]);
                }}
                aria-label="Game speed"
                data-testid="speed-slider"
              />
              <SpeedLabel>{SPEED_STEP_LABELS[speedIndex]}</SpeedLabel>
            </ToggleLabel>
          </SpeedRow>
          <VolumeControls
            announcementVolume={announcementVolume}
            alertVolume={alertVolume}
            onAnnouncementVolumeChange={handleAnnouncementVolumeChange}
            onAlertVolumeChange={handleAlertVolumeChange}
            onToggleAnnouncementMute={handleToggleAnnouncementMute}
            onToggleAlertMute={handleToggleAlertMute}
          />
          {gameStarted && managerModeAllowed && (
            <ManagerModeControls
              managerMode={managerMode}
              strategy={strategy}
              managedTeam={managedTeam}
              teams={resolvedTeamLabels}
              notifPermission={notifPermission}
              gameStarted={gameStarted}
              gameOver={gameOver}
              onManagerModeChange={handleManagerModeChange}
              onStrategyChange={(e) => setStrategy(e.target.value as Strategy)}
              onManagedTeamChange={(e) => setManagedTeam(Number(e.target.value) === 1 ? 1 : 0)}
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
        </AutoPlayGroup>
      </Controls>
      {gameStarted && managerMode && (
        <React.Suspense fallback={null}>
          <DecisionPanel strategy={strategy} countdownPaused={paused} />
        </React.Suspense>
      )}
    </>
  );
};

export default GameControls;
