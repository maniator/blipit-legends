import * as React from "react";

import type { TimeOfDay } from "@blipit/league";
import type { QualityLevel, TeamLook } from "@blipit/scene3d/renderer/types";
import type { State } from "@feat/gameplay/context/index";
import { appLog } from "@shared/utils/logger";

import { visitFailed } from "../analytics/visit";
import type { BroadcastSettings } from "../components/settings";
import type { Director } from "../director/Director";
import { failureReason, GraphicsLost, whyFailed } from "../downloadProblem";
import { fetchCode } from "../offline/fetchCode";
import type { BroadcastScene } from "../renderer/scene/BroadcastScene";
import type { Laundry } from "../renderer/scene/dirt";
import { rostersOf } from "../renderer/scene/rosters";
import { type SavedNumbers, Shirts } from "../renderer/scene/shirts";
import type { SavedPlayerLooks } from "../timeline/physique";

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
  const code = await import("../renderer/stadium");
  arrived = true;
  return code;
};

interface Options {
  canvas: React.RefObject<HTMLCanvasElement | null>;
  settings: BroadcastSettings;
  timeOfDay: TimeOfDay;
  looks: readonly [TeamLook, TeamLook];
  identity: string;
  /** Read when the scene is built. */
  state: () => State;
  reducedMotion: boolean;
  /** The same one all game. */
  laundry: Laundry;
  /** Numbers saved with the players of both teams. Read when the scene is built. */
  shirtNumbers: SavedNumbers;
  /** Looks saved with the players of both teams. Read when the scene is built. */
  playerLooks: SavedPlayerLooks;
}

/** Loads the ballpark and players, and rebuilds them when quality or time of day changes. */
export const useBroadcastScene = (options: Options): SceneStatus => {
  const { canvas, settings, timeOfDay, looks, identity, reducedMotion, laundry } = options;
  const state = React.useRef(options.state);
  state.current = options.state;
  const shirtNumbers = React.useRef(options.shirtNumbers);
  shirtNumbers.current = options.shirtNumbers;
  const playerLooks = React.useRef(options.playerLooks);
  playerLooks.current = options.playerLooks;
  const { quality } = settings;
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
      const game = state.current();
      const shirts = new Shirts(shirtNumbers.current);
      const looks = JSON.parse(looksKey) as [TeamLook, TeamLook];
      for (const side of [0, 1] as const) looks[side].fanShirts = shirts.fanShirts(game, side);
      const options = {
        canvas: surface,
        quality: quality === "auto" ? autoQuality() : quality,
        adaptive: quality === "auto",
        timeOfDay,
        looks,
        identity,
        rosters: rostersOf(game, playerLooks.current),
        baseUrl: import.meta.env.BASE_URL,
        reducedMotion: reduced.current,
        laundry,
        shirtNumbers: shirtNumbers.current,
        playerLooks: playerLooks.current,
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
  }, [canvas, pictured, quality, timeOfDay, looksKey, identity, laundry]);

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
  /** The game goes on for listeners while the page is hidden; nothing needs drawing then. */
  playsUnseen?: boolean;
  onFrame?: (scene: BroadcastScene) => void;
}

/** Hidden tabs get no animation frames; a slow timer keeps the clock current instead. */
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
  const { director, status, camera, floating = false, playsUnseen = false, onFrame } = options;
  const latest = React.useRef({ camera, onFrame, floating });
  latest.current = { camera, onFrame, floating };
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
    // A game that waited while the page was away must not make up for it on return.
    const onVisibility = () => {
      if (!document.hidden) last = performance.now();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      overdue.current = () => {};
      window.clearInterval(ticker);
      document.removeEventListener("visibilitychange", onVisibility);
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
      const incomplete = building && (director.frame()?.elapsed ?? 0) < scene.settingUp;
      waited = incomplete ? waited + (now - last) / 1000 : 0;
      const early = incomplete && waited < LONGEST_WAIT;
      const seconds = early ? (now - last) / 1000 : advance();
      if (early) last = now;
      const shown = director.frame();
      const { clip, paused } = director.snapshot();
      building = !!shown && !shown.replaying && scene.prepare(shown.script);
      // A highlight opens in the middle of a play, so its people must all be there first. The
      // last picture stays up behind the cover meanwhile.
      if (clip && building && waited < LONGEST_WAIT) return;
      const still = paused && !clip;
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
      if (document.hidden && !latest.current.floating) {
        advance();
        return;
      }
      const wait = document.hidden ? BACKGROUND_GAP_MS : FRAME_OVERDUE_MS;
      if (performance.now() - drawn >= wait) draw();
    };
    const hidden = window.setInterval(() => {
      if (!document.hidden) return;
      const seconds = advance();
      if (!director.snapshot().paused) unseen += seconds;
    }, HIDDEN_TICK_MS);
    // Even that timer slows down or stops in the background. The game waited meanwhile, so the
    // time away must not be made up for on return.
    const onVisibility = () => {
      if (!document.hidden) last = performance.now();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      overdue.current = () => {};
      cancelAnimationFrame(frame);
      window.clearInterval(hidden);
      document.removeEventListener("visibilitychange", onVisibility);
    };
  }, [director, status]);

  React.useEffect(() => {
    if (!floating && !playsUnseen) return;
    // Written in one expression so that the bundler recognises the worker.
    const ticker = new Worker(new URL("../floating/ticker.worker.ts", import.meta.url), {
      type: "module",
    });
    ticker.onmessage = () => overdue.current();
    return () => ticker.terminate();
  }, [floating, playsUnseen]);
};
