import * as React from "react";

import { useOutOfView } from "@feat/gameplay/hooks/useAway";
import { sendEvent } from "@shared/utils/analytics";

/** Whoever has watched this long came to play. The studio's other games use the same limit. */
const ENGAGED_AFTER_MS = 30_000;

/** How long games ran in front of the player since the page loaded. */
let playedMs = 0;
let runningSince: number | undefined;
let engagedTimer: number | undefined;
let engaged = false;
let listening = false;

/** The visit that `session_end` last reported to, and the seconds already told to earlier ones. */
let visit: string | undefined;
let toldBefore = 0;
let told = 0;

const totalMs = (): number =>
  playedMs + (runningSince === undefined ? 0 : performance.now() - runningSince);

const reportEngaged = (engaged_by: "command" | "play"): void => {
  if (engaged) return;
  engaged = true;
  window.clearTimeout(engagedTimer);
  sendEvent("engaged", { engaged_by });
};

/** The player gave an order as the manager: answered a question or made a substitution. */
export const reportCommand = (): void => reportEngaged("command");

/** Reports the time so far. Browsers don't promise a last chance, so the newest report counts. */
const reportTime = (final: boolean): void => {
  const seconds = Math.floor(totalMs() / 1000);
  if (seconds === told) return;
  const now = window.blipitReport?.visit;
  if (now !== visit) toldBefore = told;
  visit = now;
  told = seconds;
  sendEvent("session_end", { seconds: seconds - toldBefore, final });
};

const start = (): (() => void) => {
  if (!listening) {
    listening = true;
    document.addEventListener("visibilitychange", () => document.hidden && reportTime(false));
    window.addEventListener("pagehide", () => reportTime(true));
  }
  runningSince = performance.now();
  if (!engaged)
    engagedTimer = window.setTimeout(() => reportEngaged("play"), ENGAGED_AFTER_MS - playedMs);
  return () => {
    window.clearTimeout(engagedTimer);
    playedMs = totalMs();
    runningSince = undefined;
    // The window over other apps was closed, and the page may never be seen again.
    if (document.hidden) reportTime(false);
  };
};

/** Counts the time a game is `running`, so neither paused nor over, where it can be seen. */
export const useTimePlayed = (running: boolean): void => {
  const counts = !useOutOfView() && running;
  React.useEffect(() => (counts ? start() : undefined), [counts]);
};
