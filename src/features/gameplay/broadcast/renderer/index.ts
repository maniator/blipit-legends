import type { BroadcastCue, CueOptions } from "@feat/gameplay/broadcast/audio";
import type { AudienceBeat } from "@feat/gameplay/broadcast/audio/audience";
import type { MusicCue } from "@feat/gameplay/broadcast/audio/musicCue";
import { homeCelebration } from "@feat/gameplay/broadcast/audio/reaction";
import { loadCharacterFactory } from "@feat/gameplay/broadcast/characters";
import type { FlightCall } from "@feat/gameplay/broadcast/commentary/performance";
import {
  broadcastElapsedAtProgress,
  type BroadcastSnapshot,
  type FieldTransitionCue,
  sampleBroadcastIdle,
  sampleBroadcastPlay,
  sampleFieldTransition,
} from "@feat/gameplay/broadcast/model";
import { isAttempt } from "@feat/gameplay/broadcast/model/actionClock";
import { sampleRoutines } from "@feat/gameplay/broadcast/model/routines";
import { BROADCAST_REALISTIC_PACE_MS } from "@feat/gameplay/broadcast/pacingConstants";
import {
  broadcastHidden,
  floatingFrameBudget,
  onBroadcastVisibility,
  requestBroadcastFrame,
} from "@feat/gameplay/broadcast/pip/visibility";
import { createStadium } from "@feat/gameplay/broadcast/stadium";
import type { TimeOfDay } from "@feat/gameplay/broadcast/ui/preferences";
import { Scene, Vector3 } from "three";

import { ActorPool } from "./actorPool";
import { createBall } from "./ball";
import type { CameraMode } from "./cameraDirector";
import { CameraRig } from "./cameraRig";
import { CrowdDirector } from "./crowdDirector";
import { audibleRunner, CueDirector } from "./cueDirector";
import { makeGraphics } from "./graphics";
import { LiveCalls } from "./liveCalls";
import { liveMusic } from "./liveMusic";
import { type BroadcastSceneState, PlaybackClock } from "./playback";
import type { GraphicsQuality } from "./quality";
import { drawProgress, heldScore, type Replay, revealProgress } from "./replay";
import { createSlideClay } from "./slideClay";

export type { CameraMode } from "./cameraDirector";
export type { BroadcastSceneState } from "./playback";
export type { GraphicsQuality } from "./quality";

/** Consume the actual drawing buffer synchronously, before WebGL discards it. */
export type FrameOutput = (canvas: HTMLCanvasElement, score: BroadcastSnapshot) => void;

export interface BroadcastRenderer {
  update(state: BroadcastSceneState): void;
  setFrameOutput(output?: FrameOutput): void;
  setQuality(quality: GraphicsQuality): void;
  setCamera(camera: CameraMode): void;
  setTimeOfDay(value: TimeOfDay): void;
  setReducedMotion(reducedMotion: boolean): void;
  skipPlay(): void;
  dispose(): void;
}

interface RendererOptions {
  replay?: Replay;
  host: HTMLElement;
  quality: GraphicsQuality;
  camera: CameraMode;
  reducedMotion: boolean;
  signal?: AbortSignal;
  onError(error: Error): void;
  onCue?: (cue: BroadcastCue, options?: CueOptions) => void;
  onPlayComplete?: (eventKey: string) => void;
  onOutcomePresented?: (eventKey: string) => void;
  onResultVisible?: (eventKey: string) => void;
  onTransition?: (cue?: FieldTransitionCue) => void;
  onMusic?: (cue?: MusicCue) => void;
  audienceBeat?: () => AudienceBeat | undefined;
  onFlight?: (call: FlightCall) => void;
}

const ASSET_LOAD_TIMEOUT_MS = 25_000;
// During Instant the DOM still reflects every committed pitch. Sample the
// expensive stadium at most once per second, with an immediate final frame.
const INSTANT_SAMPLE_MS = 1000;

function asError(value: unknown) {
  return value instanceof Error ? value : new Error(String(value));
}

/** One owner of the WebGL context and the presentation-only clock. */
export async function createBroadcastRenderer(
  options: RendererOptions,
): Promise<BroadcastRenderer> {
  const { host, signal, onError, replay } = options;
  signal?.throwIfAborted();
  const assets = new AbortController();
  const scene = new Scene();
  const graphics = makeGraphics(host, options.quality);
  let stadium: Awaited<ReturnType<typeof createStadium>> | undefined;
  let factory: Awaited<ReturnType<typeof loadCharacterFactory>> | undefined;
  let pool: ActorPool | undefined;
  let camera: CameraRig | undefined;
  let ball: ReturnType<typeof createBall> | undefined;
  let clay: ReturnType<typeof createSlideClay> | undefined;
  let resizeObserver: ResizeObserver | undefined;
  let quality = options.quality;
  let cameraMode = options.camera;
  let reducedMotion = options.reducedMotion;
  let disposed = false;
  let raf: (() => void) | undefined;
  let unsubscribeVisibility: (() => void) | undefined;
  let previousTime = 0;
  let nextFrameDue = 0;
  let nextSample = 0;
  let sampleTimer: ReturnType<typeof setTimeout> | undefined;
  let newDelivery = false;
  let idleTime = 0;
  let restMs = 0;
  const clock = new PlaybackClock();
  // Recording a clip is bookkeeping, including at Instant. Wake a resting
  // renderer only for transport changes or to restore the live frame on exit.
  let wasReplaying = false;
  const unsubscribeReplay = replay?.subscribe(() => {
    const replaying = Boolean(replay.getState().clip);
    if (replaying || wasReplaying) schedule();
    wasReplaying = replaying;
  });
  const cues = new CueDirector();
  const crowd = new CrowdDirector();
  const cuePosition = new Vector3();
  const liveCalls = new LiveCalls();
  let phase: FieldTransitionCue["phase"] | undefined;
  let phaseKind: FieldTransitionCue["kind"] | undefined;
  let displayedScore: BroadcastSnapshot | undefined;
  let frameOutput: FrameOutput | undefined;
  let floatingOnly = false;
  let rejectInitialization: ((error: Error) => void) | undefined;
  let assetTimeout: ReturnType<typeof setTimeout> | undefined;

  function finishInitialization() {
    rejectInitialization = undefined;
    if (assetTimeout !== undefined) clearTimeout(assetTimeout);
    assetTimeout = undefined;
  }

  function dispose() {
    if (disposed) return;
    disposed = true;
    unsubscribeReplay?.();
    rejectInitialization?.(new DOMException("3D initialization canceled", "AbortError"));
    finishInitialization();
    assets.abort();
    clearTimeout(sampleTimer);
    raf?.();
    resizeObserver?.disconnect();
    unsubscribeVisibility?.();
    graphics.canvas.removeEventListener("webglcontextlost", contextLost);
    signal?.removeEventListener("abort", dispose);
    camera?.dispose();
    pool?.dispose();
    ball?.dispose();
    clay?.dispose();
    stadium?.dispose();
    factory?.dispose();
    graphics.dispose();
  }

  function fail(error: unknown) {
    if (!disposed) {
      const cause = asError(error);
      if (rejectInitialization) {
        // The still-pending create promise reports initialization failures.
        // Avoid a duplicate runtime callback followed by the caller's catch.
        rejectInitialization(cause);
        dispose();
        return;
      }
      dispose();
      onError(cause);
    }
  }

  function contextLost(event: Event) {
    event.preventDefault();
    fail(new Error("The graphics context was lost. Switch to Classic or retry 3D."));
  }

  function resize() {
    if (disposed) return;
    const preset = graphics.preset;
    if (graphics.setQuality(quality) !== preset) {
      // Automatic quality may change after reorienting a device.
      stadium?.setQuality(graphics.preset);
    }
    const { width, height } = graphics.resize(floatingOnly);
    camera?.resize(width, height);
    schedule();
  }

  function schedule() {
    clearTimeout(sampleTimer);
    sampleTimer = undefined;
    if (!raf && !disposed && !broadcastHidden() && camera) {
      raf = requestBroadcastFrame(render);
    }
  }

  function syncScoreboard() {
    if (!clock.current || !stadium) return;
    const { snapshot, play } = clock.current;
    const displayed =
      replay?.display() ??
      (play && !clock.canShowOutcome(revealProgress(play))
        ? heldScore(play, clock.progress)
        : snapshot);
    if (displayed === displayedScore) return;
    displayedScore = displayed;
    stadium.setScoreboard({
      away: displayed.teamLabels[0],
      home: displayed.teamLabels[1],
      awayScore: displayed.score[0],
      homeScore: displayed.score[1],
      inning: displayed.gameOver
        ? "FINAL"
        : `${displayed.atBat === 0 ? "TOP" : "BOT"} ${displayed.inning}`,
    });
  }

  function notifyPresentation() {
    if (replay?.getState().clip) return;
    const result = clock.takeOutcome(revealProgress(clock.current?.play));
    const completed = clock.takeCompletion();
    if (result) options.onOutcomePresented?.(result);
    if (completed) options.onPlayComplete?.(completed);
  }

  function settleHidden() {
    crowd.reset();
    if (phase) options.onTransition?.();
    phase = phaseKind = undefined;
    if (replay?.getState().clip) return;
    clock.finish();
    syncScoreboard();
    // No visible frame can be produced in the background. Release the gate
    // rather than blocking simulation; the canvas redraws on visibility.
    notifyPresentation();
  }

  function refreshOutput() {
    const detached = Boolean(frameOutput && document.hidden && !broadcastHidden());
    if (detached === floatingOnly) return schedule();
    floatingOnly = detached;
    resize();
  }

  function visibility() {
    clearTimeout(sampleTimer);
    sampleTimer = undefined;
    raf?.();
    raf = undefined;
    previousTime = 0;
    if (broadcastHidden()) settleHidden();
    else refreshOutput();
  }

  function render(now: number) {
    raf = undefined;
    if (disposed || broadcastHidden() || !camera || !pool || !ball) return;
    const elapsed = previousTime ? now - previousTime : 34;
    // Cap refresh to 30 FPS on touch devices and paused sessions; desktop up
    // to 60 FPS. Preserve elapsed playback time when skipping display frames.
    const budget = frameOutput
      ? floatingFrameBudget()
      : clock.current?.paused && !clock.animating && !replay?.animating
        ? 1000 / 30
        : graphics.frameBudget;
    if (previousTime && now < nextFrameDue - 1) {
      schedule();
      return;
    }
    // Keep the cadence independent of the actual animation timestamps. Rounding
    // every interval up to a refresh tick would halve the draw rate at 75 Hz
    // and cause unnecessary downscaling even on a completely idle GPU.
    const consecutive = previousTime !== 0;
    nextFrameDue = (consecutive && now - nextFrameDue < budget ? nextFrameDue : now) + budget;
    previousTime = now;
    const delta = Math.min(elapsed, 100);
    let emitCue: (() => void) | undefined;
    let transition: FieldTransitionCue | undefined;
    let observation: FlightCall | undefined;
    try {
      if (clock.current) {
        const clip = replay?.getState().clip;
        const play = clip ?? clock.current.play;
        const snapshot = clip?.after ?? clock.current.snapshot;
        // A slow prior frame (including shader compilation) predates this
        // pitch. Show the windup first, even after a lengthy GPU stall.
        // A natural final frame may carry the crowd reaction. A forced
        // settle (Skip, background, reduced motion) must stay silent.
        const liveFrame = clock.animating;
        const previous = clip && replay ? replay.progress : clock.progress;
        if (clip) replay?.tick(delta);
        // Compiling the first stadium view or resuming after a GPU stall
        // must not consume the walk-up before a second frame can be seen.
        else
          clock.tick(
            newDelivery ? Math.min(elapsed, 34) : clock.transition ? delta : elapsed,
            reducedMotion,
          );
        syncScoreboard();
        const progress = drawProgress(
          play,
          previous,
          clip && replay ? replay.progress : clock.progress,
        );
        const sampled =
          play && progress < 1
            ? sampleBroadcastPlay(play, progress)
            : !clip && clock.transition
              ? sampleFieldTransition(clock.transition, clock.transitionProgress)
              : sampleBroadcastIdle(snapshot);
        if (!clip) {
          if (newDelivery || progress < 1 || sampled.transition || reducedMotion) restMs = 0;
          else if (!clock.current.paused && !liveFrame) restMs += delta;
          if (!reducedMotion && !clock.current.paused) idleTime += delta;
        }
        newDelivery = false;
        const frame = sampleRoutines(sampled, {
          snapshot,
          play,
          progress,
          transitionProgress: clock.transitionProgress,
          restMs: clip ? 0 : restMs,
          reducedMotion,
          speed: clip ? BROADCAST_REALISTIC_PACE_MS : clock.current.speed,
        });
        if (!clip) transition = frame.transition;
        if (
          play &&
          !clip &&
          liveFrame &&
          !reducedMotion &&
          clock.current.speed >= BROADCAST_REALISTIC_PACE_MS &&
          progress < revealProgress(play)
        ) {
          observation = liveCalls.observe(frame, progress, play, clock.current.speed);
        }
        stadium?.setCrowdFrame(
          crowd.sample({
            frame,
            snapshot,
            play,
            progress,
            delta,
            liveFrame,
            music: !clip && clock.transition ? options.audienceBeat?.() : undefined,
            paused: clock.current.paused,
            replay: Boolean(clip),
            reducedMotion: reducedMotion || (!clip && clock.current.speed <= 150),
          }),
        );
        const motionTime = clip
          ? broadcastElapsedAtProgress(BROADCAST_REALISTIC_PACE_MS, clip, progress)
          : idleTime;
        const position = pool.update(frame, motionTime / 2500);
        const slider =
          !reducedMotion && isAttempt(play?.kind)
            ? frame.players.find((player) => player.hands?.slide)
            : undefined;
        if (slider && !clay && (graphics.preset === "high" || graphics.preset === "ultra")) {
          clay = createSlideClay();
          scene.add(clay.points);
        }
        clay?.update(slider, graphics.preset);
        ball.group.position.fromArray(position);
        const gripping =
          frame.phase === "reset" &&
          position !== frame.ball &&
          frame.players.some((player) => player.routine?.kind === "grip");
        ball.group.visible = (frame.phase !== "reset" || gripping) && !play?.intentionalWalk;
        if (
          !reducedMotion &&
          ball.group.visible &&
          position === frame.ball &&
          (clock.animating || replay?.animating)
        ) {
          ball.group.rotation.x += delta * 0.025;
        }
        const marker =
          !clip &&
          cues.update({
            play,
            speed: clock.current.speed,
            progress: clock.progress,
            silent: !liveFrame || reducedMotion || clock.current.speed <= 150,
            frame,
          });
        const cue = typeof marker === "object" ? marker.impact : marker;
        camera.update({
          frame,
          kind: play?.kind,
          contact: play?.contact,
          thirdOut: play?.before.outs === 2,
          delta,
          reducedMotion,
          seeking: Boolean(clip && !replay?.animating),
          replaying: Boolean(clip),
        });
        if (observation && !cue) emitCue = () => options.onCue?.("anticipation", { strength: 0.7 });
        if (cue && options.onCue) {
          const sound: CueOptions = {};
          if (cue === "cheer" && play) sound.celebration = homeCelebration(play.before, play.after);
          if (["bat", "glove", "backstop", "run", "slide"].includes(cue)) {
            const actor =
              cue === "run"
                ? audibleRunner(frame)
                : (frame.players.find(({ motion, attempt }) => motion === cue && attempt) ??
                  frame.players.find(({ motion }) => motion === cue));
            if (cue === "run") {
              sound.stride = play?.stealBase ?? play?.before.pitchKey;
              if (!actor?.attempt) sound.strength = 0.42;
            }
            const slide = actor?.hands?.slide;
            if (slide) sound.slide = slide.hook ? "hook" : slide.style;
            camera.camera.updateMatrixWorld();
            // Local Foley comes from the on-screen ball/actor; crowd is diffuse.
            cuePosition.fromArray(actor?.position ?? position).project(camera.camera);
            sound.pan = Math.max(-1, Math.min(1, cuePosition.x));
          }
          emitCue = () => {
            options.onCue?.(cue, sound);
            if (typeof marker === "object") {
              if (marker.ruling) options.onCue?.(marker.ruling);
              if (marker.crowd) options.onCue?.(marker.crowd);
            }
          };
        }
      }
      stadium?.setView(camera.camera);
      const instant = !replay?.getState().clip && clock.current?.speed === 0;
      // Changing the pixel ratio clears the drawing buffer. Do it before
      // rendering, especially when this is the last frame of the game.
      if (
        consecutive &&
        !reducedMotion &&
        !instant &&
        clock.current &&
        !clock.current.paused &&
        !replay?.getState().clip &&
        !graphics.observe(elapsed, budget)
      ) {
        fail(new Error("The device cannot render 3D reliably at reduced resolution."));
        return;
      }
      graphics.renderer.render(scene, camera.camera);
      if (displayedScore) frameOutput?.(graphics.canvas, displayedScore);
      nextSample = instant ? performance.now() + INSTANT_SAMPLE_MS : 0;
      // A failed draw must never announce a catch or scoring reaction.
      emitCue?.();
      if (!replay?.getState().clip) {
        const result = clock.takeVisibleResult();
        if (result) options.onResultVisible?.(result);
      }
      if (observation) options.onFlight?.(observation);
      if (!replay?.getState().clip && clock.animating && !reducedMotion)
        options.onMusic?.(liveMusic(clock));
      if (transition?.phase !== phase || transition?.kind !== phaseKind) {
        phase = transition?.phase;
        phaseKind = transition?.kind;
        options.onTransition?.(transition);
      }
      notifyPresentation();
      // A settled paused (or completed) game needs no frame loop. A manual
      // pitch, resize, settings change or free-view interaction can redraw it.
      const active =
        clock.current &&
        !instant &&
        !reducedMotion &&
        !clock.current.paused &&
        !clock.current.snapshot.gameOver;
      if (active || clock.animating || replay?.animating || crowd.animating) schedule();
      // OrbitControls change events wake the paused/free camera while moving
      // and during damping. An idle free view does not require its own RAF.
      else if (!raf) previousTime = 0;
    } catch (error) {
      fail(error);
    }
  }

  try {
    // Assets load only after the user requests 3D; avoid retaining them on a
    // route-change or mode-switch that occurs during their network requests.
    const initializationDeadline = new Promise<never>((_, reject) => {
      rejectInitialization = reject;
      assetTimeout = setTimeout(
        () => reject(new Error("Timed out loading the local 3D stadium and player assets.")),
        ASSET_LOAD_TIMEOUT_MS,
      );
    });
    signal?.addEventListener("abort", dispose, { once: true });
    graphics.canvas.addEventListener("webglcontextlost", contextLost);
    // Each pending asset owns its cleanup even if the other load rejects first.
    const stadiumLoad = createStadium(scene, graphics.preset, assets.signal).then((loaded) => {
      if (disposed) loaded.dispose();
      else stadium = loaded;
    });
    const characterLoad = loadCharacterFactory(assets.signal).then((loaded) => {
      if (disposed) loaded.dispose();
      else factory = loaded;
      return loaded;
    });
    const [, readyFactory] = await Promise.race([
      Promise.all([stadiumLoad, characterLoad]),
      initializationDeadline,
    ]);
    finishInitialization();
    if (disposed) throw new DOMException("3D initialization canceled", "AbortError");
    pool = new ActorPool(scene, readyFactory);
    camera = new CameraRig(graphics.canvas, options.camera, schedule);
    ball = createBall();
    scene.add(ball.group);
    host.append(graphics.canvas);
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    unsubscribeVisibility = onBroadcastVisibility(visibility);
    resize();
    visibility();
    return {
      update(state) {
        if (disposed) return;
        const previous = clock.current;
        if (state.play && state.play.eventKey !== previous?.play?.eventKey) newDelivery = true;
        clock.update(state);
        if (broadcastHidden()) settleHidden();
        else {
          if (reducedMotion) clock.finish();
          const delay = nextSample - performance.now();
          if (
            state.speed === 0 &&
            previous?.speed === 0 &&
            !state.paused &&
            !previous.paused &&
            !state.snapshot.gameOver &&
            delay > 0
          ) {
            // Keep only the newest clock state. One trailing draw covers a
            // manager decision or any other gap in the stream of pitches.
            if (!raf) sampleTimer ??= setTimeout(schedule, delay);
            return;
          }
          syncScoreboard();
          schedule();
        }
      },
      setFrameOutput(output) {
        if (disposed || output === frameOutput) return;
        frameOutput = output;
        // A paused or completed scene has no scheduled draw. Deliver it once.
        refreshOutput();
      },
      setQuality(value) {
        if (disposed || value === quality) return;
        quality = value;
        resize();
      },
      setCamera(value) {
        if (disposed || value === cameraMode) return;
        cameraMode = value;
        camera?.setMode(value);
        schedule();
      },
      setTimeOfDay(value) {
        if (disposed) return;
        stadium?.setTimeOfDay(value);
        schedule();
      },
      setReducedMotion(value) {
        reducedMotion = value;
        if (value && replay?.animating) replay.toggle();
        if (value) clock.finish();
        if (broadcastHidden()) settleHidden();
        else {
          syncScoreboard();
          schedule();
        }
      },
      skipPlay() {
        if (disposed) return;
        crowd.reset();
        clock.finish();
        syncScoreboard();
        if (broadcastHidden()) notifyPresentation();
        else schedule();
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
