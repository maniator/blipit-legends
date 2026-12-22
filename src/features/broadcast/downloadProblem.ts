/** Words for a viewer whose 3D view did not start. */
export const whyFailed = (error: unknown): string => {
  if (!navigator.onLine)
    return "You're offline and 3D isn't saved on this device yet, so the game is in Classic view. Connect once, then choose 3D.";
  return error instanceof TypeError
    ? "3D Broadcast could not be downloaded. Check your connection, reload the page, then choose 3D again."
    : "3D Broadcast stopped working, so the game is in Classic view. Choose 3D to try again, or reload the page first if it keeps stopping.";
};
