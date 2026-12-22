import type { FailureReason } from "./analytics/events";

/** Thrown when the browser takes the graphics card away, usually to save memory. */
export class GraphicsLost extends Error {}

/** The same failure as a short code, for the usage reports. */
export const failureReason = (error: unknown): FailureReason => {
  if (!navigator.onLine) return "offline";
  if (error instanceof GraphicsLost) return "graphics_lost";
  return error instanceof TypeError && /fetch|import|load|network/i.test(error.message)
    ? "download"
    : "crash";
};

/** Words for a viewer whose 3D view did not start. */
export const whyFailed = (error: unknown): string => {
  if (!navigator.onLine)
    return "You're offline and 3D isn't saved on this device yet, so the game is in Classic view. Connect once, then choose 3D.";
  return error instanceof TypeError
    ? "3D Broadcast could not be downloaded. Check your connection, then choose 3D to try again."
    : "3D Broadcast stopped working, so the game is in Classic view. Choose 3D to try again.";
};
