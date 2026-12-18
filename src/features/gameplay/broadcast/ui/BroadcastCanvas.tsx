import * as React from "react";

import {
  type BroadcastAudio,
  type BroadcastVolumes,
  createBroadcastAudio,
} from "@feat/gameplay/broadcast/audio";
import {
  broadcastPlayDuration,
  type BroadcastSnapshot,
  createBroadcastSnapshot,
  deriveBroadcastPlay,
} from "@feat/gameplay/broadcast/model";
import { selectBroadcastGraphic } from "@feat/gameplay/broadcast/model/graphics";
import { type BroadcastPacer, broadcastRest } from "@feat/gameplay/broadcast/model/pacing";
import { BROADCAST_REALISTIC_PACE_MS } from "@feat/gameplay/broadcast/pacingConstants";
import type { BroadcastRenderer } from "@feat/gameplay/broadcast/renderer";
import { createBroadcastRenderer } from "@feat/gameplay/broadcast/renderer";
import { Replay } from "@feat/gameplay/broadcast/renderer/replay";
import type { State } from "@feat/gameplay/context/gameStateTypes";
import { useGameContext, useSimulationEvent } from "@feat/gameplay/context/index";
import { cancelAnnouncements, isAnnouncementPlaying } from "@feat/gameplay/utils/announce";
import { reducedMotionQuery } from "@shared/utils/mediaQueries";

import type { TeamWithRoster } from "@storage/types";

import type { CameraMode, GraphicsQuality, PlaybackState } from "./preferences";
import ReplayControls from "./ReplayControls";
import Scorebug from "./Scorebug";
import {
  BroadcastViewport,
  FieldStatus,
  FullscreenButton,
  LoadingOverlay,
  SkipPlayButton,
  ViewMessage,
  ViewportHost,
} from "./styles";
import { useFrameField } from "./useFrameField";

export interface BroadcastCanvasProps {
  pacer: BroadcastPacer;
  onPresentedState?: (state: State | null, log?: readonly string[]) => void;
  camera: CameraMode;
  quality: GraphicsQuality;
  playback: PlaybackState;
  volumes: BroadcastVolumes;
  customTeams: readonly TeamWithRoster[];
  onFailure: (error: unknown) => void;
}

function useReducedMotion() {
  const [reduced, setReduced] = React.useState(
    () => typeof window.matchMedia === "function" && window.matchMedia(reducedMotionQuery).matches,
  );
  React.useEffect(() => {
    if (typeof window.matchMedia !== "function") return;
    const query = window.matchMedia(reducedMotionQuery);
    const onChange = () => setReduced(query.matches);
    query.addEventListener("change", onChange);
    return () => query.removeEventListener("change", onChange);
  }, []);
  return reduced;
}

export default function BroadcastCanvas({
  pacer,
  onPresentedState,
  camera,
  quality,
  playback,
  volumes,
  customTeams,
  onFailure,
}: BroadcastCanvasProps) {
  const context = useGameContext();
  const event = useSimulationEvent();
  const host = React.useRef<HTMLDivElement>(null);
  const viewport = React.useRef<HTMLDivElement>(null);
  const renderer = React.useRef<BroadcastRenderer | null>(null);
  const audio = React.useRef<BroadcastAudio | null>(null);
  const [activePlay, setActivePlay] = React.useState<string | null>(null);
  const [heldSnapshot, setHeldSnapshot] = React.useState<BroadcastSnapshot | null>(null);
  const pendingOutcome = React.useRef<string | null>(null);
  const manualPlay = React.useRef(false);
  const [replay] = React.useState(() => new Replay());
  const replayFrame = React.useSyncExternalStore(replay.subscribe, replay.display);
  React.useLayoutEffect(() => {
    pacer.setPresenting(activePlay !== null || replayFrame !== null);
  }, [pacer, activePlay, replayFrame]);
  const [ready, setReady] = React.useState(false);
  const [fullscreenError, setFullscreenError] = React.useState(false);
  const [isFullscreen, setIsFullscreen] = React.useState(false);
  useFrameField({ viewport, ready, hasDecision: Boolean(context.pendingDecision) });
  const reducedMotion = useReducedMotion();
  const snapshot = React.useMemo(
    () => createBroadcastSnapshot(context, customTeams, event),
    [context, customTeams, event],
  );
  const previous = React.useRef<typeof snapshot | null>(null);
  const canReplay =
    ready && !activePlay && !context.pendingDecision && (playback.paused || snapshot.gameOver);
  React.useLayoutEffect(() => {
    if (!canReplay) replay.stop();
  }, [canReplay, replay]);
  const previousLog = React.useRef<readonly string[]>(context.log);
  const settings = React.useRef({ quality, camera, reducedMotion });
  settings.current = { quality, camera, reducedMotion };
  const currentFrame = React.useRef({
    snapshot,
    play: null as ReturnType<typeof deriveBroadcastPlay>,
    ...playback,
  });

  const releaseOutcome = React.useCallback(
    (key: string) => {
      pacer.reveal(key);
      if (pendingOutcome.current !== key) return;
      pendingOutcome.current = null;
      setHeldSnapshot(null);
      onPresentedState?.(null);
    },
    [onPresentedState, pacer],
  );

  // Register a lease before updating the renderer. In particular, a synchronous
  // settle (Instant, reduced motion, or hidden) must not race lease creation.
  React.useLayoutEffect(() => {
    pacer.setPaused(playback.paused);
    if (!playback.paused) manualPlay.current = false;
    const prior = previous.current;
    const priorLog = previousLog.current;
    previousLog.current = context.log;
    const sameEvent =
      prior?.gameId === snapshot.gameId &&
      prior?.pitchKey === snapshot.pitchKey &&
      prior?.event?.sequence === snapshot.event?.sequence;
    const next = prior ? deriveBroadcastPlay(prior, snapshot) : null;
    const play = next ?? (sameEvent ? currentFrame.current.play : null);
    if (!sameEvent) {
      if (!next) replay.reset();
      else if (renderer.current) replay.remember(next);
      pacer.clear();
      pendingOutcome.current = null;
      setHeldSnapshot(null);
      onPresentedState?.(null);
      setActivePlay(null);
      manualPlay.current = false;
      if (next && renderer.current) {
        const duration = broadcastPlayDuration(playback.speed, next);
        if (duration > 0) {
          manualPlay.current = playback.paused;
          setActivePlay(next.eventKey);
          pendingOutcome.current = next.eventKey;
          setHeldSnapshot(next.before);
          onPresentedState?.(event?.before ?? null, priorLog);
        }
        if (playback.speed >= BROADCAST_REALISTIC_PACE_MS) {
          pacer.begin(next.eventKey, broadcastRest(next, playback.speed), () => {
            cancelAnnouncements();
            audio.current?.clearCues();
            renderer.current?.skipPlay();
          });
        }
      }
    }
    if (playback.speed < BROADCAST_REALISTIC_PACE_MS) pacer.clear();
    // Entering Realistic mid-flight must wait for the already-running play.
    if (
      sameEvent &&
      play &&
      activePlay === play.eventKey &&
      playback.speed >= BROADCAST_REALISTIC_PACE_MS
    ) {
      pacer.begin(play.eventKey, broadcastRest(play, playback.speed), () => {
        cancelAnnouncements();
        audio.current?.clearCues();
        renderer.current?.skipPlay();
      });
    }
    currentFrame.current = { snapshot, play, ...playback };
    previous.current = snapshot;
    renderer.current?.update(currentFrame.current);
  }, [snapshot, playback, pacer, event, activePlay, onPresentedState, context.log, replay]);

  const skip = () => {
    if (activePlay === null) return;
    cancelAnnouncements();
    audio.current?.clearCues();
    pacer.skip(activePlay);
    renderer.current?.skipPlay();
  };

  React.useEffect(() => {
    const instance = createBroadcastAudio({ isCommentaryPending: isAnnouncementPlaying });
    audio.current = instance;
    return () => {
      instance.dispose();
      audio.current = null;
    };
  }, []);
  React.useEffect(() => {
    audio.current?.setVolumes(volumes);
    audio.current?.setPaused(
      playback.speed <= 150 || (playback.paused && !(manualPlay.current && activePlay !== null)),
    );
  }, [volumes, playback, activePlay]);

  React.useEffect(() => {
    if (!host.current) return;
    const controller = new AbortController();
    pacer.setReady(false);
    pacer.setPaused(currentFrame.current.paused);
    const onError = (cause: unknown) => {
      if (!controller.signal.aborted) onFailure(cause);
    };
    void createBroadcastRenderer({
      host: host.current,
      replay,
      ...settings.current,
      onError,
      signal: controller.signal,
      onCue: (cue, options) => audio.current?.cue(cue, options),
      onOutcomePresented: releaseOutcome,
      onPlayComplete: (key) => {
        pacer.complete(key);
        releaseOutcome(key);
        setActivePlay((current) => (current === key ? null : current));
      },
    })
      .then((instance) => {
        if (controller.signal.aborted) {
          instance.dispose();
          return;
        }
        renderer.current = instance;
        instance.setQuality(settings.current.quality);
        instance.setCamera(settings.current.camera);
        instance.setReducedMotion(settings.current.reducedMotion);
        currentFrame.current = { ...currentFrame.current, play: null };
        instance.update(currentFrame.current);
        pacer.setReady(true);
        pacer.setPaused(currentFrame.current.paused);
        setReady(true);
      })
      .catch(onError);

    return () => {
      controller.abort();
      pacer.setReady(false);
      onPresentedState?.(null);
      renderer.current?.dispose();
      renderer.current = null;
    };
  }, [onFailure, pacer, releaseOutcome, onPresentedState, replay]);

  React.useEffect(() => {
    renderer.current?.setQuality(quality);
  }, [quality]);
  React.useEffect(() => {
    renderer.current?.setCamera(camera);
  }, [camera]);
  React.useEffect(() => {
    renderer.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  React.useEffect(() => {
    const onFullscreen = () => setIsFullscreen(document.fullscreenElement === viewport.current);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => document.removeEventListener("fullscreenchange", onFullscreen);
  }, []);

  // A Manager Mode decision lives outside the WebGL viewport. Exit its owned
  // fullscreen immediately so the countdown/dialog stays visible and actionable.
  React.useEffect(() => {
    if (context.pendingDecision && document.fullscreenElement === viewport.current) {
      void document.exitFullscreen().catch(() => setFullscreenError(true));
    }
  }, [context.pendingDecision, isFullscreen]);

  const displayed = replayFrame ?? heldSnapshot ?? snapshot;
  const graphic = React.useMemo(
    () =>
      selectBroadcastGraphic({ snapshot, state: context, event, reveal: heldSnapshot === null }),
    [snapshot, context, event, heldSnapshot],
  );
  const occupied = displayed.players.flatMap((player) =>
    player.role === "runner" && player.base ? [player.base] : [],
  );
  const bases = occupied.length ? `Runners on ${occupied.join(", ")}` : "Bases empty";
  const fullscreen = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else if (viewport.current?.requestFullscreen) await viewport.current.requestFullscreen();
      else {
        setFullscreenError(true);
        return;
      }
      setFullscreenError(false);
    } catch {
      setFullscreenError(true);
    }
  };

  return (
    <>
      <BroadcastViewport
        ref={viewport}
        data-testid="broadcast-viewport"
        data-ready={ready}
        aria-busy={!ready}
      >
        <ViewportHost ref={host} />
        {!ready && <LoadingOverlay role="status">Loading players and stadium…</LoadingOverlay>}
        {ready && (
          <Scorebug
            snapshot={displayed}
            pitcherPitchCount={displayed.pitcherPitchCount}
            graphic={replayFrame ? undefined : graphic}
          />
        )}
        {ready && activePlay && (
          <SkipPlayButton type="button" onClick={skip} aria-label="Skip current play">
            Skip play
          </SkipPlayButton>
        )}
        <FullscreenButton
          type="button"
          data-testid="broadcast-fullscreen"
          onClick={() => void fullscreen()}
          disabled={!ready || (Boolean(context.pendingDecision) && !isFullscreen)}
        >
          {isFullscreen ? "Exit fullscreen" : "Fullscreen"}
        </FullscreenButton>
        {canReplay && <ReplayControls replay={replay} reducedMotion={reducedMotion} />}
      </BroadcastViewport>
      <FieldStatus>{bases}</FieldStatus>
      {camera === "free" && (
        <FieldStatus>
          Drag to orbit. Pinch or scroll to zoom. Use arrow keys to orbit and +/− to zoom when the
          field is focused.
        </FieldStatus>
      )}
      {fullscreenError && (
        <ViewMessage role="status">Fullscreen is unavailable on this device.</ViewMessage>
      )}
    </>
  );
}
