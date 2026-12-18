export interface WindowOptions {
  signal: AbortSignal;
  close: () => void;
  setPaused: (paused: boolean) => void;
}

/** A MediaStream has no duration. Chrome exposes transport buttons for it
 * only when both Media Session actions are installed. Keep audio with the
 * existing booth and ballpark, never play a second copy through the video. */
export function mediaControls(
  video: HTMLVideoElement,
  { signal, setPaused, close }: WindowOptions,
) {
  const session = navigator.mediaSession;
  const current = () => !signal.aborted && document.pictureInPictureElement === video;
  // Capture stays live to show the score even while the game is paused.
  // A platform restart may only undo a pause caused by the video itself.
  let gamePaused = true;
  let interrupted = false;
  video.addEventListener(
    "pause",
    () => {
      if (!current() || gamePaused) return;
      interrupted = true;
      setPaused(true);
    },
    { signal },
  );
  video.addEventListener(
    "play",
    () => {
      if (interrupted && current()) setPaused(false);
      interrupted = false;
    },
    { signal },
  );
  const resume = () => {
    if (video.paused)
      void video.play().catch(() => {
        if (!signal.aborted) close();
      });
  };
  if (session?.setActionHandler) {
    for (const action of ["play", "pause"] as const) {
      try {
        session.setActionHandler(action, () => {
          if (!current()) return;
          interrupted = false;
          gamePaused = action === "pause";
          setPaused(gamePaused);
        });
        signal.addEventListener("abort", () => session.setActionHandler(action, null), {
          once: true,
        });
      } catch {
        /* Some platforms expose a subset of actions. */
      }
    }
    signal.addEventListener(
      "abort",
      () => {
        session.playbackState = "none";
      },
      { once: true },
    );
  }
  return (paused: boolean) => {
    if (!current()) return;
    gamePaused = paused;
    if (session) session.playbackState = paused ? "paused" : "playing";
    if (!paused) {
      interrupted = false;
      resume();
    }
  };
}
