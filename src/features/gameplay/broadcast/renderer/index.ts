import type { BroadcastCue, CueOptions } from "@feat/gameplay/broadcast/audio";
import { loadCharacterFactory } from "@feat/gameplay/broadcast/characters";
import { RELEASE, sampleBroadcastIdle, sampleBroadcastPlay } from "@feat/gameplay/broadcast/model";
import { createStadium } from "@feat/gameplay/broadcast/stadium";
import { Scene, Vector3 } from "three";

import { ActorPool } from "./actorPool";
import { createBall } from "./ball";
import type { CameraMode } from "./cameraDirector";
import { CameraRig } from "./cameraRig";
import { CueDirector } from "./cueDirector";
import { makeGraphics } from "./graphics";
import { type BroadcastSceneState, PlaybackClock } from "./playback";
import type { GraphicsQuality } from "./quality";

export type { CameraMode } from "./cameraDirector";
export type { BroadcastSceneState } from "./playback";
export type { GraphicsQuality } from "./quality";

export interface BroadcastRenderer {
  update(state: BroadcastSceneState): void;
  setQuality(quality: GraphicsQuality): void;
  setCamera(camera: CameraMode): void;
  setReducedMotion(reducedMotion: boolean): void;
  dispose(): void;
}

interface RendererOptions {
  host: HTMLElement;
  quality: GraphicsQuality;
  camera: CameraMode;
  reducedMotion: boolean;
  signal?: AbortSignal;
  onError(error: Error): void;
  onCue?: (cue: BroadcastCue, options?: CueOptions) => void;
}

function asError(value: unknown) {
  return value instanceof Error ? value : new Error(String(value));
}

/** One owner of the WebGL context and the presentation-only clock. */
export async function createBroadcastRenderer(
  options: RendererOptions,
): Promise<BroadcastRenderer> {
  const { host, signal, onError } = options;
  signal?.throwIfAborted();
  const scene = new Scene();
  const graphics = makeGraphics(host, options.quality);
  let stadium: Awaited<ReturnType<typeof createStadium>> | undefined;
  let factory: Awaited<ReturnType<typeof loadCharacterFactory>> | undefined;
  let pool: ActorPool | undefined;
  let camera: CameraRig | undefined;
  let ball: ReturnType<typeof createBall> | undefined;
  let resizeObserver: ResizeObserver | undefined;
  let quality = options.quality;
  let cameraMode = options.camera;
  let reducedMotion = options.reducedMotion;
  let disposed = false;
  let raf = 0;
  let previousTime = 0;
  let idleTime = 0;
  const clock = new PlaybackClock();
  const cues = new CueDirector();
  const cuePosition = new Vector3();

  function dispose() {
    if (disposed) return;
    disposed = true;
    cancelAnimationFrame(raf);
    resizeObserver?.disconnect();
    document.removeEventListener("visibilitychange", visibility);
    graphics.canvas.removeEventListener("webglcontextlost", contextLost);
    signal?.removeEventListener("abort", dispose);
    camera?.dispose();
    pool?.dispose();
    ball?.dispose();
    stadium?.dispose();
    factory?.dispose();
    graphics.dispose();
  }

  function fail(error: unknown) {
    if (!disposed) {
      dispose();
      onError(asError(error));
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
    const { width, height } = graphics.resize();
    camera?.resize(width, height);
    schedule();
  }

  function schedule() {
    if (!raf && !disposed && !document.hidden && camera) {
      raf = requestAnimationFrame(render);
    }
  }

  function visibility() {
    cancelAnimationFrame(raf);
    raf = 0;
    previousTime = 0;
    if (document.hidden) clock.finish();
    else schedule();
  }

  function render(now: number) {
    raf = 0;
    if (disposed || document.hidden || !camera || !pool || !ball) return;
    const elapsed = previousTime ? now - previousTime : 34;
    // Cap refresh to 30 FPS on touch devices and paused sessions; desktop up
    // to 60 FPS. Preserve elapsed playback time when skipping display frames.
    const budget = clock.current?.paused ? 1000 / 30 : graphics.frameBudget;
    if (previousTime && elapsed < budget - 2) {
      // Keep previousTime anchored to the last rendered frame.
      schedule();
      return;
    }
    previousTime = now;
    const delta = Math.min(elapsed, 100);
    try {
      if (clock.current) {
        const { snapshot, play, paused } = clock.current;
        clock.tick(elapsed, reducedMotion);
        const frame =
          play && clock.progress < 1
            ? sampleBroadcastPlay(play, clock.progress)
            : sampleBroadcastIdle(snapshot);
        if (!reducedMotion && !paused) idleTime += delta;
        pool.update(frame, (idleTime % 2500) / 2500);
        ball.group.position.fromArray(frame.ball);
        // In the settled state the pitcher holds the ball inside the glove;
        // don't show an unattached release-point sphere floating in midair.
        const stealing = play?.kind === "steal" || play?.kind === "caught-stealing";
        ball.group.visible =
          frame.phase !== "reset" &&
          !play?.intentionalWalk &&
          (stealing || clock.progress >= RELEASE);
        if (!reducedMotion && ball.group.visible && clock.progress < 1) {
          ball.group.rotation.x += delta * 0.025;
        }
        const cue = cues.update({
          play,
          progress: clock.progress,
          silent: reducedMotion || clock.current.speed <= 150,
          frame,
        });
        camera.update({ frame, kind: play?.kind, delta, reducedMotion });
        if (cue && options.onCue) {
          let pan: number | undefined;
          if (["bat", "glove", "run", "slide"].includes(cue)) {
            const actor = frame.players.find(({ motion }) => motion === cue);
            camera.camera.updateMatrixWorld();
            // Local Foley comes from the on-screen ball/actor; crowd is diffuse.
            cuePosition.fromArray(actor?.position ?? frame.ball).project(camera.camera);
            pan = Math.max(-1, Math.min(1, cuePosition.x));
          }
          options.onCue(cue, { pan, strength: play?.walkOff ? 1 : undefined });
        }
      }
      stadium?.setView(camera.camera);
      graphics.renderer.render(scene, camera.camera);
      if (!clock.current?.paused && !graphics.observe(elapsed)) {
        fail(new Error("The device cannot render 3D reliably at reduced resolution."));
        return;
      }
      // A settled paused (or completed) game needs no frame loop. A manual
      // pitch, resize, settings change or free-view interaction can redraw it.
      const active = clock.current && !clock.current.paused && !clock.current.snapshot.gameOver;
      if (active || clock.progress < 1 || cameraMode === "free") schedule();
      else previousTime = 0;
    } catch (error) {
      fail(error);
    }
  }

  try {
    // Assets load only after the user requests 3D; avoid retaining them on a
    // route-change or mode-switch that occurs during their network requests.
    signal?.addEventListener("abort", dispose, { once: true });
    graphics.canvas.addEventListener("webglcontextlost", contextLost);
    // Each pending asset owns its cleanup even if the other load rejects first.
    const stadiumLoad = createStadium(scene, graphics.preset).then((loaded) => {
      if (disposed) loaded.dispose();
      else stadium = loaded;
    });
    const characterLoad = loadCharacterFactory().then((loaded) => {
      if (disposed) loaded.dispose();
      else factory = loaded;
      return loaded;
    });
    const [, readyFactory] = await Promise.all([stadiumLoad, characterLoad]);
    if (disposed) throw new DOMException("3D initialization canceled", "AbortError");
    pool = new ActorPool(scene, readyFactory);
    camera = new CameraRig(graphics.canvas, options.camera);
    ball = createBall();
    scene.add(ball.group);
    host.append(graphics.canvas);
    resizeObserver = new ResizeObserver(resize);
    resizeObserver.observe(host);
    document.addEventListener("visibilitychange", visibility);
    resize();
    visibility();
    return {
      update(state) {
        if (disposed) return;
        clock.update(state);
        if (document.hidden) clock.finish();
        const { snapshot } = state;
        stadium?.setScoreboard({
          away: snapshot.teamLabels[0],
          home: snapshot.teamLabels[1],
          awayScore: snapshot.score[0],
          homeScore: snapshot.score[1],
          inning: snapshot.gameOver
            ? "FINAL"
            : `${snapshot.atBat === 0 ? "TOP" : "BOT"} ${snapshot.inning}`,
        });
        schedule();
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
      setReducedMotion(value) {
        reducedMotion = value;
        if (value) clock.finish();
        schedule();
      },
      dispose,
    };
  } catch (error) {
    dispose();
    throw error;
  }
}
