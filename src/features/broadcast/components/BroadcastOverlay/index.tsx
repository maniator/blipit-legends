import * as React from "react";

import { ANNOUNCERS } from "@feat/broadcast/booth";
import PhotoMode from "@feat/broadcast/photo/PhotoMode";
import { useGameContext } from "@feat/gameplay/context/index";

import FinalCard from "../FinalCard";
import FreeViewBar from "../FreeViewBar";
import GraphicCard from "../GraphicCard";
import { useGraphicQueue } from "../graphics/useGraphicQueue";
import Icon from "../Icon";
import { DecisionDock, ManagerPanel } from "../ManagerDock";
import type { BroadcastOverlayProps } from "../props";
import ReplayBar from "../ReplayBar";
import Scorebug from "../Scorebug";
import { scorebugView, thirdOutView } from "../scorebugView";
import { nextCamera } from "../settings";
import SettingsPanel from "../SettingsPanel";
import { IconButton } from "../shared.styles";
import type { PanelName } from "../TransportBar";
import TransportBar from "../TransportBar";
import { useDocumentHidden } from "../useDocumentHidden";
import { useHasKeyboard } from "../useHasKeyboard";
import { useIdleControls } from "../useIdleControls";
import { useShortcuts } from "../useShortcuts";
import ViewActions from "../ViewActions";
import {
  BugSlot,
  Caption,
  FinalSlot,
  Frame,
  LowerSlot,
  Panel,
  PanelHeader,
  SideSlot,
  Stage,
  TransportSlot,
} from "./styles";

/** Everything drawn over the 3D view. All essential information is ordinary, readable DOM. */
const BroadcastOverlay: React.FunctionComponent<BroadcastOverlayProps> = ({
  teams,
  revealed,
  settings,
  onSettingsChange,
  playback,
  replay,
  fullscreen,
  floating,
  picture,
  photo,
  alerts,
  voice,
  manager,
  caption,
  reducedMotion,
  onNewGame,
  isCommitting = false,
}) => {
  const state = useGameContext();
  const overlayRef = React.useRef<HTMLDivElement>(null);
  const [panel, setPanel] = React.useState<PanelName | null>(null);
  const [hiddenFinal, setHiddenFinal] = React.useState<string | null>(null);
  const pageHidden = useDocumentHidden();

  const replaying = replay !== null;
  const graphic = useGraphicQueue({
    revealed,
    pacing: settings.pacing,
    held: playback.paused || replaying || photo.open,
    unfolding: playback.unfolding,
  });

  const playOnAir = graphic?.kind === "play" || graphic?.kind === "homerun";
  const view = (playOnAir && revealed ? thirdOutView(revealed) : null) ?? scorebugView(state);

  const { controls } = manager;
  const managing = controls !== null && controls.managerMode && !state.gameOver;
  const deciding = managing && state.pendingDecision !== null;

  // A game restarted from the final card gets its own final card.
  const gameKey = `${state.gameInstanceId ?? ""}-${revealed?.seq ?? 0}`;
  const showFinal = state.gameOver && !graphic && !replaying && hiddenFinal !== gameKey;

  const hasKeyboard = useHasKeyboard();
  const closeRef = React.useRef<HTMLButtonElement>(null);
  const openerRef = React.useRef<Element | null>(null);
  const panelRef = React.useRef<HTMLElement>(null);
  // Opened while this decision waits, so on small stages the panel goes in front of it.
  const [openedOver, setOpenedOver] = React.useState<typeof state.pendingDecision>(null);
  const inFront = panel !== null && (!deciding || openedOver === state.pendingDecision);
  const togglePanel = (name: PanelName) => {
    const covered =
      panelRef.current !== null && getComputedStyle(panelRef.current).display === "none";
    const opening = panel === null || covered;
    if (opening) {
      openerRef.current = document.activeElement;
      setOpenings((count) => count + 1);
    }
    setPanel(panel === name && !covered ? null : name);
    setOpenedOver(deciding ? state.pendingDecision : null);
  };
  // On upright phones the panel covers the button that opened it, so focus goes along.
  const [openings, setOpenings] = React.useState(0);
  React.useEffect(() => {
    if (openings > 0) closeRef.current?.focus({ preventScroll: true });
  }, [openings]);
  const open = panel !== null;
  React.useEffect(() => {
    if (!open && openerRef.current instanceof HTMLElement)
      openerRef.current.focus({ preventScroll: true });
  }, [open]);

  const { onOpenChange: onPhotoOpenChange } = photo;
  const openPhoto = deciding ? null : () => onPhotoOpenChange(true);
  // The game stands still during a photo, but one answered elsewhere may bring up the next.
  React.useEffect(() => {
    if (photo.open && deciding) onPhotoOpenChange(false);
  }, [photo.open, deciding, onPhotoOpenChange]);
  const photoRef = React.useRef<HTMLButtonElement>(null);
  const closePhoto = () => {
    onPhotoOpenChange(false);
    refocusPhoto.current = true;
  };
  const refocusPhoto = React.useRef(false);
  React.useEffect(() => {
    if (photo.open || !refocusPhoto.current) return;
    refocusPhoto.current = false;
    photoRef.current?.focus({ preventScroll: true });
  }, [photo.open]);

  useShortcuts(settings.shortcuts && !photo.open, {
    k: state.gameOver ? null : () => playback.onPausedChange(!playback.paused),
    n: playback.onSkip,
    r: replay ? replay.onExit : playback.onReplay,
    c: () => onSettingsChange({ camera: nextCamera(settings.camera) }),
    f: fullscreen.onToggle,
    p: openPhoto,
    escape: panel ? () => setPanel(null) : null,
  });

  const controlsIdle = useIdleControls(
    overlayRef,
    playback.paused || replaying || deciding || photo.open || panel !== null || state.gameOver,
  );

  const panelTitle =
    panel === "settings" ? "Broadcast settings" : controls ? "Manager" : "Simulation";

  return (
    <Stage ref={overlayRef} data-testid="broadcast-overlay">
      <Frame $busy={deciding || panel !== null} $away={photo.open}>
        <BugSlot>
          <Scorebug view={view} teams={teams} teamNames={state.teamLabels} />
        </BugSlot>
        <LowerSlot
          $covered={deciding || panel !== null}
          $clear={controlsIdle && !settings.captions}
        >
          {graphic && !replaying && (
            <GraphicCard graphic={graphic} teams={teams} reducedMotion={reducedMotion} />
          )}
        </LowerSlot>
        {showFinal && (
          <FinalSlot>
            <FinalCard
              onNewGame={onNewGame}
              isCommitting={isCommitting}
              onHide={() => setHiddenFinal(gameKey)}
            />
          </FinalSlot>
        )}
        <SideSlot $tall={inFront}>
          {managing && (
            <DecisionDock
              controls={controls}
              countdownPaused={playback.paused || replaying || pageHidden}
              yields={inFront}
              overlayRef={overlayRef}
            />
          )}
          {panel && (
            <Panel ref={panelRef} $yields={!inFront} aria-label={panelTitle}>
              <PanelHeader>
                <h2>{panelTitle}</h2>
                <IconButton
                  ref={closeRef}
                  type="button"
                  onClick={() => setPanel(null)}
                  aria-label={`Close ${panelTitle.toLowerCase()}`}
                >
                  <Icon name="close" />
                </IconButton>
              </PanelHeader>
              {panel === "settings" ? (
                <SettingsPanel
                  settings={settings}
                  onChange={onSettingsChange}
                  picture={picture}
                  alerts={alerts}
                  voice={voice}
                  hasKeyboard={hasKeyboard}
                />
              ) : (
                <ManagerPanel manager={manager} />
              )}
            </Panel>
          )}
        </SideSlot>
        {settings.captions && caption && !floating?.failed && (
          <Caption data-testid="broadcast-caption">
            <strong>{ANNOUNCERS[caption.speaker].first}</strong>
            {caption.text}
          </Caption>
        )}
        {floating?.failed && (
          <Caption role="alert">This browser could not open the floating window.</Caption>
        )}
        <TransportSlot
          $idle={controlsIdle}
          $deciding={deciding}
          $covered={inFront}
          data-idle={controlsIdle}
        >
          {replay ? (
            <ReplayBar replay={replay} />
          ) : (
            <TransportBar
              playback={playback}
              settings={settings}
              onSettingsChange={onSettingsChange}
              canManage={controls !== null}
              gameOver={state.gameOver}
              openPanel={panel}
              onTogglePanel={togglePanel}
            />
          )}
          <ViewActions
            fullscreen={replaying ? null : fullscreen}
            floating={replaying ? null : floating}
            onPhoto={openPhoto}
            photoRef={photoRef}
          />
          {settings.camera === "free" && !deciding && panel === null && (
            <FreeViewBar
              onReset={picture.onResetView}
              onLeave={() => onSettingsChange({ camera: "auto" })}
            />
          )}
        </TransportSlot>
      </Frame>
      {photo.open && (
        <PhotoMode
          photo={photo}
          view={view}
          teams={teams}
          teamNames={state.teamLabels}
          onResetView={picture.onResetView}
          onClose={closePhoto}
        />
      )}
    </Stage>
  );
};

export default BroadcastOverlay;
