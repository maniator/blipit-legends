import type { FailureReason } from "./events";
import { track } from "./events";

/** Starting a game builds the page twice in a row; the first one is not a visit. */
const COUNTS_AFTER_MS = 1000;

let openedAt = 0;
let timer: number | undefined;
let counted = false;

/** Something worth reporting happened, so this is a visit however short it was. */
const count = (): void => {
  window.clearTimeout(timer);
  if (!counted) track("broadcast_opened");
  counted = true;
};

/** 3D was asked for; its code is about to download. Returns what to call when it is left. */
export const openVisit = (): (() => void) => {
  window.clearTimeout(timer);
  openedAt = performance.now();
  counted = false;
  timer = window.setTimeout(count, COUNTS_AFTER_MS);
  const mine = timer;
  return () => window.clearTimeout(mine);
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

export const visitClosed = (finished: boolean): void => {
  if (!counted) return;
  track("broadcast_closed", {
    visit_seconds: Math.round((performance.now() - openedAt) / 1000),
    finished: finished ? "yes" : "no",
  });
};
