/** An error that comes back every frame must not flood the reports. Counted per page load. */
const MOST_ERRORS = 10;

const reported = new Set<unknown>();

/**
 * Tells PostHog about an error, on the live site only. Pass `handled` when the player saw a
 * message about it instead of a broken page. docs/analytics.md says what is sent.
 */
export const reportError = (error: unknown, handled = false): void => {
  if (typeof window.blipitReport !== "function" || !navigator.onLine) return;
  const same = error instanceof Error ? `${error.name} ${error.stack}` : error;
  if (reported.has(same) || reported.size >= MOST_ERRORS) return;
  reported.add(same);
  // Most visits never need it.
  void import("./errorReports")
    .then(({ sendError }) => sendError(error, handled))
    .catch(() => undefined);
};

/** Reports every error that nothing in the game catches. */
export const reportErrors = (): void => {
  window.addEventListener("error", ({ error }) => reportError(error));
  window.addEventListener("unhandledrejection", ({ reason }) => reportError(reason));
};
