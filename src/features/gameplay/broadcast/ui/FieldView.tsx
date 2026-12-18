import * as React from "react";

import { viewerAvailable } from "@feat/gameplay/broadcast/cache/viewerChunks";
import type { BroadcastPacer } from "@feat/gameplay/broadcast/model/pacing";
import ClassicPicture from "@feat/gameplay/broadcast/pip/ClassicPicture";
import { FloatingPlayer } from "@feat/gameplay/broadcast/pip/FloatingPlayer";
import {
  type FloatingControls,
  useFloatingPlayer,
} from "@feat/gameplay/broadcast/pip/useFloatingPlayer";
import Diamond from "@feat/gameplay/components/Diamond";
import type { State } from "@feat/gameplay/context/gameStateTypes";
import { useStadiumAudio } from "@feat/gameplay/hooks/useStadiumAudio";
import { appLog } from "@shared/utils/logger";
import { useLocalStorage } from "usehooks-ts";

import type { TeamWithRoster } from "@storage/types";

import type { BroadcastCanvasProps } from "./BroadcastCanvas";
import {
  CAMERA_OPTIONS,
  cameraMode,
  GRAPHICS_QUALITIES,
  graphicsQuality,
  type PlaybackState,
  timeOfDay,
  TIMES_OF_DAY,
  type ViewMode,
  viewMode,
} from "./preferences";
import { StadiumControls, useStadiumLevels } from "./StadiumControls";
import {
  ErrorMessage,
  FieldViewLayout,
  FullscreenButton,
  ViewMessage,
  ViewSelect,
  ViewToolbar,
} from "./styles";

interface Props {
  playback: PlaybackState;
  player?: FloatingControls;
  gameStarted?: boolean;
  gameOver?: boolean;
  onFullscreenControls?: (host: HTMLDivElement | null) => void;
  onManagerControls?: (host: HTMLDivElement | null) => void;
  pacer: BroadcastPacer;
  onPresentedState?: (state: State | null, log?: readonly string[]) => void;
  customTeams: readonly TeamWithRoster[];
  mode: ViewMode;
  onModeChange: (mode: ViewMode) => void;
}

type CanvasComponent = React.ComponentType<BroadcastCanvasProps>;
const silent = { crowd: 0, ambience: 0, effects: 0, music: 0 };
const inactive: FloatingControls = {
  setPaused: () => {},
  muted: false,
  setMuted: () => {},
  decision: false,
};

class BroadcastErrorBoundary extends React.Component<
  React.PropsWithChildren<{ onFailure: (error: unknown) => void }>,
  { failed: boolean }
> {
  state = { failed: false };
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(error: unknown) {
    this.props.onFailure(error);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

export default function FieldView({
  playback,
  player = inactive,
  gameStarted = false,
  gameOver = false,
  onFullscreenControls,
  onManagerControls,
  customTeams,
  mode,
  onModeChange: setMode,
  pacer,
  onPresentedState,
}: Props) {
  const [storedQuality, setQuality] = useLocalStorage<unknown>("broadcastQuality", "automatic");
  const [storedCamera, setCamera] = useLocalStorage<unknown>("broadcastCamera", "automatic");
  const [storedTime, setTime] = useLocalStorage<unknown>("broadcastTimeOfDay", "day");
  const lighting = timeOfDay(storedTime);
  const levels = useStadiumLevels();
  const audio = useStadiumAudio({
    mode,
    playback,
    gameStarted,
    pacer,
    volumes: player.muted ? silent : levels.volumes,
  });
  const floating = useFloatingPlayer(player, playback.paused);
  const { session, setReplay, close } = floating;
  const action = session ? "Exit picture-in-picture" : "Open picture-in-picture";
  React.useLayoutEffect(() => {
    if (mode === "classic") setReplay(false);
    if (!gameStarted && session) close();
  }, [mode, gameStarted, session, close, setReplay]);
  const [Canvas, setCanvas] = React.useState<CanvasComponent | null>(null);
  const [error, setError] = React.useState<string | null>(null);
  const quality = graphicsQuality(storedQuality);
  const camera = cameraMode(storedCamera);

  const onFailure = React.useCallback(
    (cause: unknown, recovery = "You can try Broadcast again.") => {
      appLog.warn("Broadcast unavailable; returning to Classic", cause);
      setError(recovery);
      setMode("classic");
    },
    [setMode],
  );

  React.useEffect(() => {
    if (mode !== "broadcast" || Canvas) return;
    let cancelled = false;
    const recovery =
      "The 3D viewer could not load. Once online, save your game, reload the page, then load the save and select 3D Broadcast.";
    const timeout = setTimeout(() => {
      if (!cancelled) {
        cancelled = true;
        onFailure(new Error("Broadcast bundle loading timed out"), recovery);
      }
    }, 25_000);
    const load = async () => {
      try {
        const available = await viewerAvailable();
        if (cancelled) return;
        if (!available) {
          onFailure(
            new Error("Offline"),
            "Reconnect and select 3D Broadcast to download the viewer.",
          );
          return;
        }
        const module = await import("./BroadcastCanvas");
        if (!cancelled) setCanvas(() => module.default);
      } catch (cause) {
        if (!cancelled) onFailure(cause, recovery);
      } finally {
        clearTimeout(timeout);
      }
    };
    void load();
    return () => {
      cancelled = true;
      clearTimeout(timeout);
    };
  }, [mode, Canvas, onFailure]);

  return (
    <FieldViewLayout aria-label="Game viewing mode">
      <ViewToolbar>
        <ViewSelect
          data-testid="field-view-mode"
          aria-label="Viewing mode"
          value={mode}
          onChange={(event) => {
            setError(null);
            setMode(viewMode(event.target.value));
          }}
        >
          <option value="classic">Classic</option>
          <option value="broadcast">3D Broadcast</option>
        </ViewSelect>
        {mode === "broadcast" && (
          <>
            <ViewSelect
              data-testid="broadcast-quality"
              disabled={Boolean(session)}
              aria-label="Graphics quality"
              value={session ? "low" : quality}
              onChange={(event) => setQuality(graphicsQuality(event.target.value))}
            >
              {GRAPHICS_QUALITIES.map((option) => (
                <option key={option} value={option}>
                  {option[0].toUpperCase() + option.slice(1)} graphics
                </option>
              ))}
            </ViewSelect>
            <ViewSelect
              data-testid="broadcast-camera"
              disabled={Boolean(session)}
              aria-label="Camera"
              value={session ? "automatic" : camera}
              onChange={(event) => setCamera(cameraMode(event.target.value))}
            >
              {CAMERA_OPTIONS.map(([option, label]) => (
                <option key={option} value={option}>
                  {label}
                </option>
              ))}
            </ViewSelect>
            <ViewSelect
              aria-label="Time of day"
              data-testid="broadcast-lighting"
              value={lighting}
              onChange={(event) => setTime(timeOfDay(event.target.value))}
            >
              {TIMES_OF_DAY.map((period) => (
                <option key={period} value={period}>
                  {period[0].toUpperCase() + period.slice(1)}
                </option>
              ))}
            </ViewSelect>
          </>
        )}
        {gameStarted && (
          <FullscreenButton
            ref={floating.button}
            type="button"
            data-testid="broadcast-pip"
            data-pip-mode={session ? (session.destination?.kind ?? "opening") : "off"}
            title={action}
            aria-label={action}
            aria-pressed={Boolean(session)}
            onClick={session ? close : floating.open}
          >
            {session ? "Exit PiP" : "PiP"}
          </FullscreenButton>
        )}
        {session?.destination?.kind === "video" && (
          <FullscreenButton
            type="button"
            aria-label={player.muted ? "Unmute broadcast" : "Mute broadcast"}
            onClick={() => player.setMuted(!player.muted)}
          >
            {player.muted ? "Unmute" : "Mute"}
          </FullscreenButton>
        )}
        <StadiumControls key={mode} {...levels} />
      </ViewToolbar>
      {floating.error && (
        <ErrorMessage role="status">
          The floating player could not open. Your game continues here.
        </ErrorMessage>
      )}
      {session && (
        <FloatingPlayer
          session={session}
          {...player}
          paused={playback.paused}
          gameOver={gameOver}
          away={floating.away}
          close={close}
          restore={floating.restore}
        />
      )}
      {session && mode === "classic" && (
        <ClassicPicture picture={session.picture} customTeams={customTeams} />
      )}
      {error && (
        <ErrorMessage role="alert" data-testid="broadcast-error">
          3D Broadcast is unavailable. Your game continues in Classic. {error}
        </ErrorMessage>
      )}
      {mode === "classic" ? (
        <Diamond />
      ) : Canvas ? (
        <BroadcastErrorBoundary onFailure={onFailure}>
          <Canvas
            pacer={pacer}
            onPresentedState={onPresentedState}
            camera={session ? "automatic" : camera}
            frameOutput={session?.picture.draw3D}
            onReplayChange={setReplay}
            lighting={lighting}
            quality={session ? "low" : quality}
            playback={playback}
            onFullscreenControls={onFullscreenControls}
            onManagerControls={onManagerControls}
            audio={audio}
            customTeams={customTeams}
            onFailure={onFailure}
          />
        </BroadcastErrorBoundary>
      ) : (
        <ViewMessage role="status">Loading 3D Broadcast…</ViewMessage>
      )}
    </FieldViewLayout>
  );
}
