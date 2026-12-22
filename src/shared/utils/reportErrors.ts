import { isDeviceFull, isOutOfSpace } from "@storage/deviceSpace";

import { onLoggedError } from "./logger";

/** An error that comes back every frame must not flood the reports. Counted per page load. */
const MOST_ERRORS = 10;
const MOST_REMEMBERED = 200;

const seen = new Set<string>();
let sent = 0;

/**
 * Tells PostHog about an error, on the live site only. Pass `handled` when the game went on or
 * showed a message about it. docs/analytics.md says what is sent.
 */
export const reportError = (error: unknown, handled = false): void => {
  if (typeof window.blipitReport !== "function" || !navigator.onLine) return;
  // Something thrown that is not an error has no place in the code to look at.
  if (!(error instanceof Error || error instanceof DOMException)) return;
  // The player is told, and storage_full counts it. The browser's small storage has a limit of its
  // own, though, and running into that on a device with room is our mistake.
  if (isDeviceFull() && isOutOfSpace(error)) return;
  const same = `${error.name} ${error.stack}`;
  if (seen.has(same) || seen.size >= MOST_REMEMBERED) return;
  seen.add(same);
  // Most visits never need it.
  void import("./errorReports")
    .then(({ sendError }) => {
      if (sent < MOST_ERRORS && sendError(error, handled)) sent += 1;
    })
    .catch(() => undefined);
};

/** Reports every error that nothing in the game catches, and those it logs and goes on after. */
export const reportErrors = (): void => {
  window.addEventListener("error", ({ error }) => reportError(error));
  window.addEventListener("unhandledrejection", ({ reason }) => reportError(reason));
  onLoggedError((error) => reportError(error, true));
};
