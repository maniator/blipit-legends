import * as React from "react";

import type { TimeOfDay } from "@blipit/league";
import type { BroadcastSettings } from "@feat/broadcast/components/settings";
import { announcerChoice } from "@feat/broadcast/components/settings";
import type { SceneStatus } from "@feat/broadcast/hooks/useBroadcastScene";

import type { ViewerChoices } from "./events";
import { track } from "./events";
import { FrameMeter } from "./FrameMeter";
import { visitFinished, visitReady } from "./visit";

/** Often enough to survive a phone closing the page, rare enough to stay out of the way. */
const REPORT_SECONDS = 300;
/** Too short to say anything about the device. */
const LEAST_SECONDS = 10;
/** Someone going through the cameras is still choosing. */
const CHOICE_SETTLES_MS = 1500;

interface Options {
  settings: BroadcastSettings;
  timeOfDay: TimeOfDay;
  status: SceneStatus;
  fullScreen: boolean;
  popOut: boolean;
  paused: boolean;
  managing: boolean;
  /** The end of this game has been shown, here or before it was loaded. */
  gameOver: boolean;
  /** The play that ended the game, once it has been shown here. */
  finalPlay: number | null;
}

const onOff = (on: boolean): "on" | "off" => (on ? "on" : "off");
const oneDecimal = (value: number): number => Math.round(value * 10) / 10;

/** Watches 3D Broadcast for the reports. Returns what the drawing loop calls for each frame. */
export const useBroadcastAnalytics = (options: Options): (() => void) => {
  const { settings, status, fullScreen, popOut, paused, managing, gameOver, finalPlay } = options;
  const { camera, pacing: pace, quality: picture, captions } = settings;
  const announcers = announcerChoice(settings);
  const choices = React.useMemo<ViewerChoices>(
    () => ({
      camera,
      pace,
      picture,
      announcers,
      captions: onOff(captions),
      full_screen: onOff(fullScreen),
      pop_out: onOff(popOut),
      manager: onOff(managing),
    }),
    [camera, pace, picture, announcers, captions, fullScreen, popOut, managing],
  );
  const latest = React.useRef({
    status,
    choices,
    timeOfDay: options.timeOfDay,
    popOut,
    idle: paused || gameOver,
  });
  latest.current = {
    ...{ status, choices, popOut, timeOfDay: options.timeOfDay },
    idle: paused || gameOver,
  };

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
      const { status, choices, timeOfDay } = latest.current;
      if (status.phase !== "ready") return;
      const { full_screen: _full, pop_out: _popOut, ...kept } = choices;
      const again = progress.loaded;
      const seconds = again ? (performance.now() - started) / 1000 : visitReady();
      track("broadcast_ready", {
        ...kept,
        load: again ? "again" : "first",
        load_seconds: oneDecimal(seconds),
        quality: status.scene.stats().quality,
        time_of_day: timeOfDay,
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
    // Closed from the pop-out window, a page that was already hidden has nothing else to say.
    window.addEventListener("pagehide", report);
    return () => {
      document.removeEventListener("visibilitychange", onVisibility);
      window.removeEventListener("pagehide", report);
      report();
      meter.interrupt();
      meter.take();
    };
  }, [meter, report]);

  const known = React.useRef(choices);
  const reportChoices = React.useCallback(() => {
    const before = known.current;
    const { choices } = latest.current;
    known.current = choices;
    for (const setting of Object.keys(choices) as (keyof ViewerChoices)[])
      if (choices[setting] !== before[setting])
        track("broadcast_choice", { setting, choice: choices[setting] });
  }, []);
  React.useEffect(() => {
    const timer = window.setTimeout(reportChoices, CHOICE_SETTLES_MS);
    return () => window.clearTimeout(timer);
  }, [choices, reportChoices]);
  // The last thing someone tried before leaving is worth knowing.
  React.useEffect(() => reportChoices, [reportChoices]);

  // Opening a game that was already over is not finishing one.
  const lastFinal = React.useRef(finalPlay);
  React.useEffect(() => {
    if (finalPlay === null || finalPlay === lastFinal.current) return;
    lastFinal.current = finalPlay;
    const { pace, manager } = latest.current.choices;
    visitFinished({ pace, manager });
  }, [finalPlay]);

  return React.useCallback(() => {
    const { popOut, idle } = latest.current;
    if (idle || (document.hidden && !popOut)) return meter.interrupt();
    if (popOut) meter.glance(performance.now());
    else meter.frame(performance.now());
    if (meter.seconds >= REPORT_SECONDS) report();
  }, [meter, report]);
};
