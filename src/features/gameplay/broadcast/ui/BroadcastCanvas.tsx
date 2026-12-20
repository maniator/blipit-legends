import * as React from "react";

import type { BroadcastAudio } from "@feat/gameplay/broadcast/audio";
import { prepareOpening } from "@feat/gameplay/broadcast/commentary/intermission";
import { neuralAvailable } from "@feat/gameplay/broadcast/commentary/neural";
import { subscribePack } from "@feat/gameplay/broadcast/commentary/pack/controller";
import { type Walkup, walkupLine } from "@feat/gameplay/broadcast/commentary/walkup";
import {
  broadcastPlayDuration,
  createBroadcastSnapshot,
  createFieldTransition,
  deriveBroadcastPlay,
  type FieldTransition,
  type FieldTransitionCue,
  fieldTransitionDuration,
} from "@feat/gameplay/broadcast/model";
import {
  liveScore,
  type ScoreboardSnapshot,
  selectBroadcastGraphic,
} from "@feat/gameplay/broadcast/model/graphics";
import {
  type BroadcastPacer,
  broadcastRest,
  introductionKey,
} from "@feat/gameplay/broadcast/model/pacing";
import { hasLiveForce, hasLiveResult } from "@feat/gameplay/broadcast/model/play";
import { BROADCAST_REALISTIC_PACE_MS } from "@feat/gameplay/broadcast/pacingConstants";
import { broadcastHidden } from "@feat/gameplay/broadcast/pip/visibility";
import type {
  BroadcastRenderer,
  BroadcastSceneState,
  FrameOutput,
} from "@feat/gameplay/broadcast/renderer";
import { createBroadcastRenderer } from "@feat/gameplay/broadcast/renderer";
import { Replay } from "@feat/gameplay/broadcast/renderer/replay";
import type { State } from "@feat/gameplay/context/gameStateTypes";
import { useGameContext, useSimulationEvent } from "@feat/gameplay/context/index";
import { usePronunciations } from "@feat/gameplay/hooks/usePronunciations";
import {
  callFlight,
  callInningBreak,
  callTradition,
  callWalkup,
  cancelAnnouncements,
  cancelFlight,
  cancelTradition,
  cancelWalkup,
  prepareWalkup,
} from "@feat/gameplay/utils/announce";
import { reducedMotionQuery } from "@shared/utils/mediaQueries";

import type { TeamWithRoster } from "@storage/types";

import type { CameraMode, GraphicsQuality, PlaybackState, TimeOfDay } from "./preferences";
import ReplayControls from "./ReplayControls";
import Scorebug from "./Scorebug";
import {
  BroadcastViewport,
  FieldStatus,
  FullscreenActions,
  FullscreenButton,
  LoadingOverlay,
  ManagerHost,
  SkipPlayButton,
  ViewMessage,
  ViewportHost,
} from "./styles";
import { useFrameField } from "./useFrameField";

interface PendingOutcome {
  key: string;
  homer?: { state: State; log: readonly string[] };
}

export interface BroadcastCanvasProps {
  frameOutput?: FrameOutput;
  onReplayChange?: (active: boolean) => void;
  onManagerControls?: (host: HTMLDivElement | null) => void;
  onFullscreenControls?: (host: HTMLDivElement | null) => void;
  pacer: BroadcastPacer;
  onPresentedState?: (state: State | null, log?: readonly string[]) => void;
  camera: CameraMode;
  lighting?: TimeOfDay;
  quality: GraphicsQuality;
  playback: PlaybackState;
  audio: React.RefObject<BroadcastAudio | null>;
  customTeams: readonly TeamWithRoster[];
  onFailure: (error: unknown) => void;
}

/** Match the start of lineup/entering in fieldTransitionCue. */
function walkupShare(transition: FieldTransition) {
  if (transition.kind === "pregame") return 0.44;
  if (transition.kind === "changeover") return transition.seventhInningStretch ? 0.23 : 0.4;
  return 0.75;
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
  frameOutput,
  onReplayChange,
  onManagerControls,
  onFullscreenControls,
  pacer,
  onPresentedState,
  camera,
  lighting = "day",
  quality,
  playback,
  audio,
  customTeams,
  onFailure,
}: BroadcastCanvasProps) {
  const context = useGameContext();
  const event = useSimulationEvent();
  // A switch from Classic can carry a completed at-bat. The 3D view
  // opens on the current lineup, with no outgoing batter or replay.
  const [entrySequence] = React.useState(event?.sequence);
  const graphicEvent = event?.sequence === entrySequence && !context.gameOver ? null : event;
  const { pronunciations } = usePronunciations();
  const incoming = React.useRef<Walkup | undefined>(undefined);
  const host = React.useRef<HTMLDivElement>(null);
  const viewport = React.useRef<HTMLDivElement>(null);
  const renderer = React.useRef<BroadcastRenderer | null>(null);
  const [activePlay, setActivePlay] = React.useState<string | null>(null);
  const [phase, setPhase] = React.useState<FieldTransitionCue>();
  const [heldSnapshot, setHeldSnapshot] = React.useState<ScoreboardSnapshot | null>(null);
  const pendingOutcome = React.useRef<PendingOutcome | null>(null);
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
  const introduction = React.useMemo(
    () =>
      walkupLine(
        context,
        customTeams,
        pronunciations,
        snapshot.event?.substitutionRole === "batter",
      ),
    [context, customTeams, pronunciations, snapshot],
  );
  React.useLayoutEffect(() => {
    incoming.current = introduction;
  }, [introduction]);
  const canReplay =
    ready && !activePlay && !context.pendingDecision && (playback.paused || snapshot.gameOver);
  React.useLayoutEffect(() => {
    if (!canReplay) replay.stop();
  }, [canReplay, replay]);
  const previousLog = React.useRef<readonly string[]>(context.log);
  const settings = React.useRef({ quality, camera, reducedMotion, lighting });
  settings.current = { quality, camera, reducedMotion, lighting };
  const currentFrame = React.useRef<BroadcastSceneState>({
    snapshot,
    play: null as ReturnType<typeof deriveBroadcastPlay>,
    ...playback,
  });

  const releaseOutcome = React.useCallback(
    (key: string) => {
      pacer.reveal(key);
      if (pendingOutcome.current?.key !== key) return;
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
    const transition = sameEvent
      ? currentFrame.current.transition
      : next && renderer.current && playback.speed >= BROADCAST_REALISTIC_PACE_MS
        ? createFieldTransition(snapshot, next)
        : null;
    if (!sameEvent) {
      cancelWalkup();
      if (!next) replay.reset();
      else if (renderer.current) replay.remember(next);
      pacer.clear();
      pendingOutcome.current = null;
      setHeldSnapshot(null);
      onPresentedState?.(null);
      setActivePlay(null);
      setPhase(undefined);
      manualPlay.current = false;
      if (next && renderer.current) {
        const duration = broadcastPlayDuration(playback.speed, next);
        if (duration > 0) {
          manualPlay.current = playback.paused;
          setActivePlay(next.eventKey);
          const pending: PendingOutcome = { key: next.eventKey };
          pendingOutcome.current = pending;
          if (next.kind === "home-run" && event) {
            // A clearance confirms the hit and runs. Keep the live batter,
            // inning, announcements and managerial gate until the trot ends.
            const { before, after } = event;
            pending.homer = {
              state: {
                ...before,
                score: after.score,
                inningRuns: after.inningRuns,
                playLog: after.playLog,
                baseLayout: after.baseLayout,
                baseRunnerIds: after.baseRunnerIds,
              },
              log: priorLog,
            };
          }
          setHeldSnapshot(next.before);
          onPresentedState?.(event?.before ?? null, priorLog);
          // Fast still needs frame-based audio and may switch to Realistic
          // while the ball is in flight. Both share this single lease.
          pacer.begin(
            next.eventKey,
            broadcastRest(next, playback.speed),
            () => {
              cancelAnnouncements();
              audio.current?.clearCues();
              renderer.current?.skipPlay();
            },
            Boolean(transition && !settings.current.reducedMotion),
          );
        }
      }
    }
    if (play && broadcastPlayDuration(playback.speed, play) === 0) pacer.clear();
    currentFrame.current = { snapshot, play, transition, ...playback };
    previous.current = snapshot;
    renderer.current?.update(currentFrame.current);
  }, [snapshot, playback, pacer, event, onPresentedState, context.log, replay, audio]);

  // Prepare only known roster facts. The first visible entrance owns the
  // loudspeaker cue. Restoring, changing views and replay never start a call.
  const paced = playback.speed >= BROADCAST_REALISTIC_PACE_MS && !reducedMotion;
  const voicesReady = React.useSyncExternalStore(subscribePack, neuralAvailable);
  React.useEffect(() => {
    const { transition, play } = currentFrame.current;
    if (
      !activePlay ||
      !paced ||
      (!transition && play?.substitutionRole !== "batter") ||
      transition?.kind === "postgame"
    )
      return;
    const talk = transition?.seventhInningStretch
      ? "stretch"
      : transition?.kind === "changeover" &&
          transition.snapshot.inning === 10 &&
          !transition.snapshot.atBat
        ? "extras"
        : transition?.kind === "changeover" && play?.before.inning === 3 && play.before.atBat
          ? "middle"
          : null;
    const cancelTalk = talk ? prepareOpening(talk) : undefined;
    const cancelPA = prepareWalkup(introduction?.text);
    return () => {
      cancelTalk?.();
      cancelPA();
    };
  }, [activePlay, introduction?.text, paced, voicesReady]);
  React.useEffect(() => {
    if (activePlay && paced && currentFrame.current.play?.substitutionRole === "pitcher")
      return prepareOpening("bullpen");
  }, [activePlay, paced, voicesReady]);

  const skip = () => {
    if (activePlay === null) return;
    cancelAnnouncements();
    audio.current?.clearCues();
    pacer.skip(activePlay);
    renderer.current?.skipPlay();
  };

  React.useEffect(() => {
    // The layout effect registers a delivery before React commits activePlay.
    // A brief pause here would restart both beds before the winning pitch.
    const presenting = activePlay !== null || pendingOutcome.current !== null;
    if (
      !presenting &&
      playback.speed > 150 &&
      (snapshot.gameOver || (playback.paused && manualPlay.current))
    ) {
      audio.current?.setPaused(true, { finishCues: true });
      return;
    }
    audio.current?.setPaused(
      playback.speed <= 150 || (playback.paused && !(manualPlay.current && presenting)),
    );
  }, [audio, playback, activePlay, snapshot.gameOver]);

  React.useEffect(() => {
    if (!host.current) return;
    const controller = new AbortController();
    const mixer = audio.current;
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
      onFlight: callFlight,
      onMusic: (cue) => audio.current?.music?.(cue),
      audienceBeat: () => audio.current?.audience?.(),
      onTransition: (cue) => {
        if (controller.signal.aborted) return;
        // Keep the new matchup during the rest between this entrance and
        // first pitch. Redisplaying the prior out here looks like a rewind.
        setPhase((old) => cue ?? (old?.phase === "entering" ? old : undefined));
        const { play, transition, snapshot, speed, paused } = currentFrame.current;
        if (!cue || speed < BROADCAST_REALISTIC_PACE_MS)
          cancelWalkup({
            allowFinish:
              !cue &&
              !paused &&
              speed >= BROADCAST_REALISTIC_PACE_MS &&
              !broadcastHidden() &&
              !settings.current.reducedMotion,
          });
        if (cue?.substitution === "pitcher" && speed >= BROADCAST_REALISTIC_PACE_MS) {
          if (cue.phase === "entering") callTradition("bullpen");
          return;
        }
        if (
          (cue?.phase === "entering" || cue?.phase === "lineup") &&
          speed >= BROADCAST_REALISTIC_PACE_MS &&
          (transition || cue.substitution === "batter")
        ) {
          // Cue progress is local to the last phase of the shot. A late
          // first frame or a stretch leaves less of the entrance for the PA.
          const exchange = transition && (cue.kind === "next-batter" || cue.kind === "home-run");
          const entrance = transition
            ? fieldTransitionDuration(speed, transition) * walkupShare(transition)
            : broadcastPlayDuration(speed, play ?? undefined) * 0.6;
          callWalkup(
            incoming.current,
            entrance * (1 - cue.progress),
            exchange && play && !paused ? broadcastRest(play, speed) : 0,
          );
        }
        if (!cue || !transition || speed < BROADCAST_REALISTIC_PACE_MS) {
          audio.current?.music?.();
          cancelTradition();
          return;
        }
        if (play) pacer.beginBreak(play.eventKey);
        if (cue.phase === "establishing") callTradition("pregame");
        if (cue.phase === "stretch") callTradition("stretch");
        if (cue.phase === "entertainment" && play?.halfChanged) {
          if (snapshot.inning === 10 && snapshot.atBat === 0) callTradition("extras");
          else if (play.before.inning === 3 && play.before.atBat) callTradition("middle");
          // Leave the first answer to the stands. Only the optional wrap
          // yields here. The third out, score and next PA keep their slots.
          else if (!audio.current?.audience?.()?.audible)
            callInningBreak(play.before.inning, play.before.atBat);
        }
      },
      onOutcomePresented: releaseOutcome,
      onResultVisible: (key) => {
        const { play } = currentFrame.current;
        if (
          controller.signal.aborted ||
          pendingOutcome.current?.key !== key ||
          play?.eventKey !== key ||
          !hasLiveResult(play)
        )
          return;
        setHeldSnapshot((held) => (held === play.before ? liveScore(play) : held));
        // The booth and full result can mention the next bag. A force
        // by itself only updates the live scorebug, including in PiP.
        if (hasLiveForce(play)) return;
        const pending = pendingOutcome.current;
        if (pending.homer) {
          onPresentedState?.(pending.homer.state, pending.homer.log);
          pending.homer = undefined;
        }
        pacer.reveal(key);
      },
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
        instance.setTimeOfDay(settings.current.lighting);
        instance.setReducedMotion(settings.current.reducedMotion);
        const { snapshot, speed, paused } = currentFrame.current;
        const intro =
          paused || broadcastHidden() || settings.current.reducedMotion || snapshot.event
            ? null
            : createFieldTransition(snapshot);
        const key = introductionKey(snapshot);
        const transition =
          fieldTransitionDuration(speed, intro) && pacer.introduce(key) ? intro : null;
        currentFrame.current = { ...currentFrame.current, play: null, transition };
        pacer.setReady(true);
        pacer.setPaused(currentFrame.current.paused);
        if (transition) {
          setActivePlay(key);
          pacer.begin(key, 350, () => instance.skipPlay());
        }
        instance.update(currentFrame.current);
        setReady(true);
      })
      .catch(onError);

    return () => {
      controller.abort();
      cancelFlight();
      cancelTradition();
      cancelWalkup();
      mixer?.music?.();
      pacer.setReady(false);
      onPresentedState?.(null);
      renderer.current?.dispose();
      renderer.current = null;
    };
  }, [onFailure, pacer, releaseOutcome, onPresentedState, replay, audio]);

  // Break graphics can show the inning summary or stretch while the
  // stadium, scorebug and PiP still show the completed half and three outs.
  const changingSides = phase?.kind === "changeover" && heldSnapshot?.outs === 3;
  const graphic = React.useMemo(
    () =>
      selectBroadcastGraphic({
        snapshot,
        state: context,
        event: graphicEvent,
        reveal: heldSnapshot === null || changingSides,
        phase: changingSides && phase.phase === "entering" ? undefined : phase,
      }),
    [snapshot, context, graphicEvent, heldSnapshot, phase, changingSides],
  );
  const liveResult = React.useMemo(() => {
    if (replayFrame || !heldSnapshot?.liveResult) return null;
    return changingSides ? { ...heldSnapshot, liveResult: graphic } : heldSnapshot;
  }, [replayFrame, heldSnapshot, changingSides, graphic]);
  React.useLayoutEffect(() => {
    if (!ready) return;
    // Substitute only this play's held frame. The renderer can deliver the
    // settled picture before React has received its outcome callback.
    const before = currentFrame.current.play?.before;
    renderer.current?.setFrameOutput(
      frameOutput && liveResult
        ? (canvas, score) =>
            frameOutput(canvas, score === before || score === heldSnapshot ? liveResult : score)
        : frameOutput,
    );
  }, [frameOutput, ready, liveResult, heldSnapshot]);

  React.useEffect(() => {
    renderer.current?.setQuality(quality);
  }, [quality]);
  React.useEffect(() => {
    renderer.current?.setCamera(camera);
  }, [camera]);
  React.useEffect(() => {
    renderer.current?.setTimeOfDay(lighting);
  }, [lighting]);
  React.useEffect(() => {
    renderer.current?.setReducedMotion(reducedMotion);
  }, [reducedMotion]);

  React.useEffect(() => {
    const onFullscreen = () => setIsFullscreen(document.fullscreenElement === viewport.current);
    document.addEventListener("fullscreenchange", onFullscreen);
    return () => document.removeEventListener("fullscreenchange", onFullscreen);
  }, []);

  const showingReplay = Boolean(replayFrame);
  React.useLayoutEffect(() => onReplayChange?.(showingReplay), [onReplayChange, showingReplay]);

  const displayed: ScoreboardSnapshot = replayFrame ?? liveResult ?? heldSnapshot ?? snapshot;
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
        <ViewportHost ref={host} $floating={Boolean(frameOutput)} />
        {!ready && <LoadingOverlay role="status">Loading players and stadium…</LoadingOverlay>}
        {ready && (
          <Scorebug
            snapshot={displayed}
            pitcherPitchCount={displayed.pitcherPitchCount}
            graphic={replayFrame ? undefined : graphic}
          />
        )}
        {ready && activePlay && (
          <SkipPlayButton
            type="button"
            onClick={skip}
            aria-label={activePlay.startsWith("pregame/") ? "Skip pregame" : "Skip current play"}
          >
            {phase?.phase === "stretch" ? "Skip stretch" : phase ? "Skip sequence" : "Skip play"}
          </SkipPlayButton>
        )}
        <ManagerHost
          ref={onManagerControls}
          data-manager-host=""
          data-testid="broadcast-manager-host"
        />
        <FullscreenActions>
          {isFullscreen && !replayFrame && <div ref={onFullscreenControls} />}
          <FullscreenButton
            type="button"
            data-testid="broadcast-fullscreen"
            onClick={() => void fullscreen()}
            disabled={!ready}
          >
            {isFullscreen ? "Exit fullscreen" : "Fullscreen"}
          </FullscreenButton>
        </FullscreenActions>
        {canReplay && <ReplayControls replay={replay} reducedMotion={reducedMotion} />}
      </BroadcastViewport>
      <FieldStatus>{displayed.liveResult?.title ?? bases}</FieldStatus>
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
