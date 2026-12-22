import * as React from "react";

import { visitFailed } from "@feat/broadcast/analytics/visit";
import type { BroadcastSettings } from "@feat/broadcast/components/settings";
import { useDocumentHidden } from "@feat/broadcast/components/useDocumentHidden";
import type { Director } from "@feat/broadcast/director/Director";
import { failureReason, GraphicsLost, whyFailed } from "@feat/broadcast/downloadProblem";
import { fetchCode } from "@feat/broadcast/offline/fetchCode";
import type { BroadcastScene } from "@feat/broadcast/renderer/scene/BroadcastScene";
import type { QualityLevel, TeamLook } from "@feat/broadcast/renderer/types";
import { appLog } from "@shared/utils/logger";

export type SceneStatus =
  /** Radio: there is no picture, and nothing for one is downloaded. */
  | { phase: "sound" }
  | { phase: "loading"; progress: number }
  | { phase: "ready"; scene: BroadcastScene; canvas: HTMLCanvasElement }
  | { phase: "failed"; reason: string };

/** Conservative on phones: heat and battery matter more than the last bit of detail. */
export const autoQuality = (): QualityLevel => {
  const cores = navigator.hardwareConcurrency || 4;
  const touch = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  if (touch) return cores >= 6 ? "medium" : "low";
  return cores >= 8 ? "high" : "medium";
};

/** The picture's code is on the page, so nothing needs to be fetched for it any more. */
let arrived = false;
const pictureCode = async () => {
  if (!arrived) await fetchCode({ picture: true });
  const code = await import("@feat/broadcast/renderer/stadium");
  arrived = true;
  return code;
};

interface Options {
  canvas: React.RefObject<HTMLCanvasElement | null>;
  settings: BroadcastSettings;
  looks: readonly [TeamLook, TeamLook];
  identity: string;
  reducedMotion: boolean;
}

/** Loads the ballpark and players, and rebuilds them when quality or time of day changes. */
export const useBroadcastScene = (options: Options): SceneStatus => {
  const { canvas, settings, looks, identity, reducedMotion } = options;
  const { quality, timeOfDay } = settings;
  const pictured = settings.watching !== "radio";
  const [status, setStatus] = React.useState<SceneStatus>(
    pictured ? { phase: "loading", progress: 0 } : { phase: "sound" },
  );
  const looksKey = JSON.stringify(looks);
  const reduced = React.useRef(reducedMotion);
  reduced.current = reducedMotion;

  React.useEffect(() => {
    if (!pictured) {
      setStatus({ phase: "sound" });
      return;
    }
    const host = canvas.current;
    if (!host) return;
    const abort = new AbortController();
    let scene: BroadcastScene | null = null;
    // A canvas keeps its first context for life, so every scene gets a fresh one.
    const surface = document.createElement("canvas");
    surface.setAttribute("aria-hidden", "true");
    surface.style.cssText = "position:absolute;inset:0;width:100%;height:100%;display:block";
    host.replaceWith(surface);
    const restore = () => surface.replaceWith(host);
    setStatus({ phase: "loading", progress: 0 });
    let failed = false;
    const fail = (error: unknown) => {
      // Losing the graphics while loading also ends the loading.
      if (abort.signal.aborted || failed) return;
      failed = true;
      appLog.error("[broadcast] 3D view unavailable:", error);
      visitFailed(failureReason(error));
      setStatus({ phase: "failed", reason: whyFailed(error) });
    };
    const open = async () => {
      const { BroadcastScene, createBallpark, loadCharacterLibrary } = await pictureCode();
      abort.signal.throwIfAborted();
      const options = {
        canvas: surface,
        quality: quality === "auto" ? autoQuality() : quality,
        adaptive: quality === "auto",
        timeOfDay,
        looks: JSON.parse(looksKey) as readonly [TeamLook, TeamLook],
        identity,
        baseUrl: import.meta.env.BASE_URL,
        reducedMotion: reduced.current,
        signal: abort.signal,
        onProgress: (progress: number) =>
          !abort.signal.aborted && setStatus({ phase: "loading", progress }),
        onContextLost: () => fail(new GraphicsLost("WebGL context lost")),
      };
      return BroadcastScene.create(options, { createBallpark, loadCharacterLibrary });
    };
    open().then((created) => {
      if (abort.signal.aborted) {
        created.dispose();
        return;
      }
      scene = created;
      setStatus({ phase: "ready", scene: created, canvas: surface });
    }, fail);
    return () => {
      abort.abort();
      scene?.dispose();
      restore();
    };
  }, [canvas, pictured, quality, timeOfDay, looksKey, identity]);

  React.useEffect(() => {
    if (status.phase === "ready") status.scene.setReducedMotion(reducedMotion);
  }, [status, reducedMotion]);

  return status;
};

interface LoopOptions {
  director: Director;
  status: SceneStatus;
  camera: BroadcastSettings["camera"];
  /** A floating window is showing the picture, so keep drawing while the page is hidden. */
  floating?: boolean;
  onFrame?: (scene: BroadcastScene) => void;
}

/** Hidden tabs get no animation frames; a slow timer keeps the game moving instead. */
const HIDDEN_TICK_MS = 500;
/** Without a frame for this long, the page is not being shown even if it claims to be. */
const FRAME_OVERDUE_MS = 250;
/** Breathing room between background frames, so a slow device never builds up a backlog. */
const BACKGROUND_GAP_MS = 15;
/** How often the clock moves on in radio, where there are no frames to draw. */
const SOUND_TICK_MS = 50;
/** The game never waits longer than this for people to be built, whatever goes wrong. */
const LONGEST_WAIT = 6;

export const useBroadcastLoop = (options: LoopOptions): void => {
  const { director, status, camera, floating = false, onFrame } = options;
  const latest = React.useRef({ camera, onFrame });
  latest.current = { camera, onFrame };
  const overdue = React.useRef<() => void>(() => {});

  // Timers instead of animation frames, which stop as soon as a phone looks at something else.
  React.useEffect(() => {
    if (status.phase !== "sound") return;
    let last = performance.now();
    const tick = () => {
      const now = performance.now();
      director.advance((now - last) / 1000);
      last = now;
    };
    overdue.current = tick;
    const ticker = window.setInterval(tick, SOUND_TICK_MS);
    return () => {
      overdue.current = () => {};
      window.clearInterval(ticker);
    };
  }, [director, status.phase]);

  React.useEffect(() => {
    if (status.phase !== "ready") return;
    const { scene } = status;
    let last = performance.now();
    let drawn = last;
    let frame = 0;
    const advance = (): number => {
      const now = performance.now();
      const seconds = (now - last) / 1000;
      last = now;
      director.advance(seconds);
      return seconds;
    };
    let building = false;
    /** Time the game went on without a picture. */
    let unseen = 0;
    let waited = 0;
    let broken = false;
    const show = () => {
      const now = performance.now();
      const incomplete = building && (director.frame()?.time ?? 0) < scene.settingUp;
      waited = incomplete ? waited + (now - last) / 1000 : 0;
      const early = incomplete && waited < LONGEST_WAIT;
      const seconds = early ? (now - last) / 1000 : advance();
      if (early) last = now;
      const shown = director.frame();
      building = !!shown && !shown.replaying && scene.prepare(shown.script);
      const still = director.snapshot().paused && !shown?.replaying;
      // Background frames are slow by design and say nothing about the device.
      if (!document.hidden) scene.measure(seconds);
      scene.render(
        shown,
        latest.current.camera,
        still ? 0 : Math.min(seconds, 0.1),
        still ? 0 : seconds + unseen,
      );
      unseen = 0;
      latest.current.onFrame?.(scene);
      drawn = performance.now();
    };
    const draw = () => {
      try {
        show();
      } catch (error) {
        if (!broken) visitFailed(failureReason(error));
        broken = true;
        throw error;
      }
    };
    const loop = () => {
      frame = requestAnimationFrame(loop);
      draw();
    };
    frame = requestAnimationFrame(loop);
    overdue.current = () => {
      const wait = document.hidden ? BACKGROUND_GAP_MS : FRAME_OVERDUE_MS;
      if (performance.now() - drawn >= wait) draw();
    };
    const hidden = window.setInterval(() => {
      if (!document.hidden) return;
      const seconds = advance();
      if (!director.snapshot().paused) unseen += seconds;
    }, HIDDEN_TICK_MS);
    return () => {
      overdue.current = () => {};
      cancelAnimationFrame(frame);
      window.clearInterval(hidden);
    };
  }, [director, status]);

  const hidden = useDocumentHidden();
  const inBackground = floating || (status.phase === "sound" && hidden);
  React.useEffect(() => {
    if (!inBackground) return;
    // Written in one expression so that the bundler recognises the worker.
    const ticker = new Worker(new URL("../floating/ticker.worker.ts", import.meta.url), {
      type: "module",
    });
    ticker.onmessage = () => overdue.current();
    return () => ticker.terminate();
  }, [inBackground]);
};
