import * as React from "react";

import { viewerAvailable } from "@feat/gameplay/broadcast/cache/viewerChunks";
import type { BroadcastPacer } from "@feat/gameplay/broadcast/model/pacing";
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
import { ErrorMessage, FieldViewLayout, ViewMessage, ViewSelect, ViewToolbar } from "./styles";

interface Props {
  playback: PlaybackState;
  onFullscreenControls?: (host: HTMLDivElement | null) => void;
  onManagerControls?: (host: HTMLDivElement | null) => void;
  pacer: BroadcastPacer;
  onPresentedState?: (state: State | null, log?: readonly string[]) => void;
  customTeams: readonly TeamWithRoster[];
  mode: ViewMode;
  onModeChange: (mode: ViewMode) => void;
}

type CanvasComponent = React.ComponentType<BroadcastCanvasProps>;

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
  const audio = useStadiumAudio({ mode, playback, volumes: levels.volumes });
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
              aria-label="Graphics quality"
              value={quality}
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
              aria-label="Camera"
              value={camera}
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
        <StadiumControls key={mode} {...levels} />
      </ViewToolbar>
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
            camera={camera}
            lighting={lighting}
            quality={quality}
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
