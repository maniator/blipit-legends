import type { BroadcastEvents, FailureReason } from "./events";
import { track } from "./events";

/** Starting a game builds the page twice in a row; the first one is not a visit. */
const COUNTS_AFTER_MS = 1000;

let openedAt = 0;
let timer: number | undefined;
let counted = false;
let finished = false;

/** Something worth reporting happened, so this is a visit however short it was. */
const count = (): void => {
  window.clearTimeout(timer);
  if (!counted) track("broadcast_opened");
  counted = true;
};

const close = (): void => {
  window.clearTimeout(timer);
  if (!counted) return;
  counted = false;
  track("broadcast_closed", {
    visit_seconds: Math.round((performance.now() - openedAt) / 1000),
    finished: finished ? "yes" : "no",
  });
};

/** 3D was asked for; its code is about to download. Returns what to call when it is left. */
export const openVisit = (): (() => void) => {
  close();
  openedAt = performance.now();
  counted = false;
  finished = false;
  timer = window.setTimeout(count, COUNTS_AFTER_MS);
  return close;
};

/** The picture appeared. Returns the seconds since 3D was asked for. */
export const visitReady = (): number => {
  count();
  return (performance.now() - openedAt) / 1000;
};

export const visitFailed = (reason: FailureReason): void => {
  count();
  track("broadcast_failed", { reason });
};

/** The game was watched to its end. */
export const visitFinished = (how: BroadcastEvents["broadcast_game_finished"]): void => {
  count();
  finished = true;
  track("broadcast_game_finished", how);
};
