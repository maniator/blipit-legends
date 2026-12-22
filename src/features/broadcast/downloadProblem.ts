import type { FailureReason } from "./analytics/events";

/** Thrown when the browser takes the graphics card away, usually to save memory. */
export class GraphicsLost extends Error {}

/** How Chrome, Firefox and Safari word it, and our own loaders, which end with the HTTP status. */
const NOT_DOWNLOADED =
  /^(failed to fetch|network ?error|the network connection|error loading|load failed|importing a module|unable to preload)|(\([45]\d\d\)|: not on the server)$/i;

/** The same failure as a short code, for the usage reports. */
export const failureReason = (error: unknown): FailureReason => {
  if (error instanceof GraphicsLost) return "graphics_lost";
  return error instanceof Error && NOT_DOWNLOADED.test(error.message) ? "download" : "crash";
};

/** Words for a viewer whose 3D view did not start. */
export const whyFailed = (error: unknown): string => {
  if (!navigator.onLine)
    return "You're offline and 3D isn't saved on this device yet, so the game is in Classic view. Connect once, then choose 3D.";
  return error instanceof TypeError
    ? "3D Broadcast could not be downloaded. Check your connection, reload the page, then choose 3D again."
    : "3D Broadcast stopped working, so the game is in Classic view. Choose 3D to try again, or reload the page first if it keeps stopping.";
};
