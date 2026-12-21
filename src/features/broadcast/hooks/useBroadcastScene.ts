import * as React from "react";

import type { BroadcastSettings } from "@feat/broadcast/components/settings";
import type { Director } from "@feat/broadcast/director/Director";
import { createBallpark } from "@feat/broadcast/renderer/ballpark";
import { loadCharacterLibrary } from "@feat/broadcast/renderer/characters";
import { SETTING_UP } from "@feat/broadcast/renderer/scene/ActorPool";
import { BroadcastScene } from "@feat/broadcast/renderer/scene/BroadcastScene";
import type { QualityLevel, TeamLook } from "@feat/broadcast/renderer/types";
import { appLog } from "@shared/utils/logger";

export type SceneStatus =
  | { phase: "loading"; progress: number }
  | { phase: "ready"; scene: BroadcastScene }
  | { phase: "failed" };

/** Conservative on phones: heat and battery matter more than the last bit of detail. */
export const autoQuality = (): QualityLevel => {
  const cores = navigator.hardwareConcurrency || 4;
  const touch = window.matchMedia?.("(pointer: coarse)").matches ?? false;
  if (touch) return cores >= 6 ? "medium" : "low";
  return cores >= 8 ? "high" : "medium";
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
  const [status, setStatus] = React.useState<SceneStatus>({ phase: "loading", progress: 0 });
  const looksKey = JSON.stringify(looks);
  const reduced = React.useRef(reducedMotion);
  reduced.current = reducedMotion;

  React.useEffect(() => {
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
    const fail = (error: unknown) => {
      if (abort.signal.aborted) return;
      appLog.error("[broadcast] 3D view unavailable:", error);
      setStatus({ phase: "failed" });
    };
    BroadcastScene.create(
      {
        canvas: surface,
        quality: quality === "auto" ? autoQuality() : quality,
        timeOfDay,
        looks: JSON.parse(looksKey) as readonly [TeamLook, TeamLook],
        identity,
        baseUrl: import.meta.env.BASE_URL,
        reducedMotion: reduced.current,
        signal: abort.signal,
        onProgress: (progress) =>
          !abort.signal.aborted && setStatus({ phase: "loading", progress }),
        onContextLost: () => fail(new Error("WebGL context lost")),
      },
      { createBallpark, loadCharacterLibrary },
    ).then((created) => {
      if (abort.signal.aborted) {
        created.dispose();
        return;
      }
      scene = created;
      setStatus({ phase: "ready", scene: created });
    }, fail);
    return () => {
      abort.abort();
      scene?.dispose();
      restore();
    };
  }, [canvas, quality, timeOfDay, looksKey, identity]);

  React.useEffect(() => {
    if (status.phase === "ready") status.scene.setReducedMotion(reducedMotion);
  }, [status, reducedMotion]);

  return status;
};

interface LoopOptions {
  director: Director;
  status: SceneStatus;
  camera: BroadcastSettings["camera"];
  onFrame?: (scene: BroadcastScene) => void;
}

/** Hidden tabs get no animation frames; a slow timer keeps the game moving instead. */
const HIDDEN_TICK_MS = 500;

export const useBroadcastLoop = ({ director, status, camera, onFrame }: LoopOptions): void => {
  const latest = React.useRef({ camera, onFrame });
  latest.current = { camera, onFrame };

  React.useEffect(() => {
    if (status.phase !== "ready") return;
    const { scene } = status;
    let last = performance.now();
    let frame = 0;
    const advance = (): number => {
      const now = performance.now();
      const seconds = (now - last) / 1000;
      last = now;
      director.advance(seconds);
      return seconds;
    };
    let building = false;
    const draw = () => {
      frame = requestAnimationFrame(draw);
      const now = performance.now();
      const early = building && (director.frame()?.time ?? 0) < SETTING_UP;
      const seconds = early ? (now - last) / 1000 : advance();
      if (early) last = now;
      const shown = director.frame();
      building = !!shown && !shown.replaying && scene.prepare(shown.script);
      const still = director.snapshot().paused && !shown?.replaying;
      scene.measure(seconds);
      scene.render(shown, latest.current.camera, still ? 0 : Math.min(seconds, 0.1));
      latest.current.onFrame?.(scene);
    };
    frame = requestAnimationFrame(draw);
    const hidden = window.setInterval(() => {
      if (document.hidden) advance();
    }, HIDDEN_TICK_MS);
    return () => {
      cancelAnimationFrame(frame);
      window.clearInterval(hidden);
    };
  }, [director, status]);
};
