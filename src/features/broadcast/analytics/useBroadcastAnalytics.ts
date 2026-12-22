import * as React from "react";

import type { BroadcastSettings } from "@feat/broadcast/components/settings";
import { announcerChoice } from "@feat/broadcast/components/settings";
import type { SceneStatus } from "@feat/broadcast/hooks/useBroadcastScene";

import type { ViewerChoices } from "./events";
import { track } from "./events";
import { FrameMeter } from "./FrameMeter";
import { visitClosed, visitReady } from "./visit";

/** Often enough to survive a phone closing the page, rare enough to stay out of the way. */
const REPORT_SECONDS = 300;
/** Too short to say anything about the device. */
const LEAST_SECONDS = 10;
/** Someone going through the cameras is still choosing. */
const CHOICE_SETTLES_MS = 1500;

interface Options {
  settings: BroadcastSettings;
  status: SceneStatus;
  fullScreen: boolean;
  popOut: boolean;
  gameOver: boolean;
}

const onOff = (on: boolean): "on" | "off" => (on ? "on" : "off");
const oneDecimal = (value: number): number => Math.round(value * 10) / 10;

/** Watches 3D Broadcast for the reports. Returns what the drawing loop calls for each frame. */
export const useBroadcastAnalytics = (options: Options): (() => void) => {
  const { settings, status, fullScreen, popOut, gameOver } = options;
  const { camera, pacing: pace, quality: picture, timeOfDay: time_of_day, captions } = settings;
  const announcers = announcerChoice(settings);
  const choices = React.useMemo<ViewerChoices>(
    () => ({
      camera,
      pace,
      picture,
      time_of_day,
      announcers,
      captions: onOff(captions),
      full_screen: onOff(fullScreen),
      pop_out: onOff(popOut),
    }),
    [camera, pace, picture, time_of_day, announcers, captions, fullScreen, popOut],
  );
  const latest = React.useRef({ status, choices, gameOver });
  latest.current = { status, choices, gameOver };

  const [meter] = React.useState(() => new FrameMeter());
  const scene = status.phase === "ready" ? status.scene : null;
  const report = React.useCallback(() => {
    if (!scene || meter.seconds < LEAST_SECONDS) return;
    const { quality, ratio } = scene.stats();
    track("broadcast_performance", {
      ...meter.take(),
      quality,
      sharpness: Math.round(ratio * 100),
    });
  }, [meter, scene]);

  const { phase } = status;
  const [progress] = React.useState({ loaded: false });
  React.useEffect(() => {
    if (phase !== "loading") return;
    const started = performance.now();
    return () => {
      const { status, choices } = latest.current;
      if (status.phase !== "ready") return;
      const { camera, pace, picture, time_of_day, announcers } = choices;
      const again = progress.loaded;
      const seconds = again ? (performance.now() - started) / 1000 : visitReady();
      track("broadcast_ready", {
        camera,
        pace,
        picture,
        time_of_day,
        announcers,
        load: again ? "again" : "first",
        load_seconds: oneDecimal(seconds),
        quality: status.scene.stats().quality,
      });
      progress.loaded = true;
    };
  }, [phase, progress]);

  // A rebuilt park starts a new measurement, so the numbers of two qualities are never mixed.
  React.useEffect(() => {
    const onVisibility = () => {
      if (!document.hidden) return;
      report();
      meter.interrupt();
    };
    document.addEventListener("visibilitychange", onVisibility);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      report();
      meter.interrupt();
      meter.take();
    };
  }, [meter, report]);

  const known = React.useRef(choices);
  React.useEffect(() => {
    const timer = window.setTimeout(() => {
      const before = known.current;
      known.current = choices;
      for (const setting of Object.keys(choices) as (keyof ViewerChoices)[])
        if (choices[setting] !== before[setting])
          track("broadcast_choice", { setting, value: choices[setting] });
    }, CHOICE_SETTLES_MS);
    return () => window.clearTimeout(timer);
  }, [choices]);

  // Opening a game that was already over is not finishing one.
  const overBefore = React.useRef(gameOver);
  const finished = React.useRef(false);
  React.useEffect(() => {
    if (gameOver && !overBefore.current) {
      finished.current = true;
      track("broadcast_game_finished");
    }
    overBefore.current = gameOver;
  }, [gameOver]);

  React.useEffect(() => () => visitClosed(finished.current), []);

  return React.useCallback(() => {
    if (document.hidden) return;
    meter.frame(performance.now());
    if (meter.seconds >= REPORT_SECONDS) report();
  }, [meter, report]);
};
