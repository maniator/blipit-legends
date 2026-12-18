interface WindowOptions {
  signal: AbortSignal;
  close: () => void;
  setPaused: (paused: boolean) => void;
}

export type Destination =
  | { kind: "document"; window: Window }
  | { kind: "video"; sync: (paused: boolean) => void }
  | { kind: "inline" };

type DocumentPiP = {
  requestWindow(options: { width: number; height: number }): Promise<Window>;
};

const inline: Destination = { kind: "inline" };

/** A MediaStream has no duration. Chrome exposes transport buttons for it
 * only when both Media Session actions are installed. Keep audio with the
 * existing booth and ballpark, never play a second copy through the video. */
function mediaControls(video: HTMLVideoElement, { signal, setPaused, close }: WindowOptions) {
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

/** A newly captured canvas has no video track metadata until its first
 * frame. Request PiP as soon as the track is ready, without waiting on
 * playback (which itself can be delayed until the tab is visible). */
async function openVideo(canvas: HTMLCanvasElement, controls: WindowOptions): Promise<Destination> {
  const { signal, close } = controls;
  const video = document.createElement("video");
  if (!video.requestPictureInPicture) return inline;
  const stream = canvas.captureStream(30);
  const lifetime = new AbortController();
  const events = { signal: lifetime.signal };
  const exit = () => {
    if (document.pictureInPictureElement === video)
      void document.exitPictureInPicture().catch(() => {});
  };
  const release = () => {
    if (lifetime.signal.aborted) return;
    lifetime.abort();
    signal.removeEventListener("abort", release);
    exit();
    video.pause();
    video.srcObject = null;
    for (const track of stream.getTracks()) track.stop();
  };
  signal.addEventListener("abort", release, { once: true });
  try {
    const track = stream.getVideoTracks()[0];
    if (!track) throw new Error("No captured video");
    video.playsInline = true;
    video.muted = true;
    video.srcObject = stream;
    const playing = video.play();
    let failedToPlay = false;
    void playing.catch(() => {
      failedToPlay = true;
    });
    if (!video.readyState) {
      await new Promise<void>((resolve, reject) => {
        const failed = () => reject(new Error("No frame from the captured canvas"));
        const timer = setTimeout(failed, 3000);
        const ready = () => {
          clearTimeout(timer);
          resolve();
        };
        video.addEventListener("loadedmetadata", ready, { ...events, once: true });
        video.addEventListener("error", failed, events);
        lifetime.signal.addEventListener(
          "abort",
          () => {
            clearTimeout(timer);
            failed();
          },
          { once: true },
        );
        void playing.catch(failed);
        (track as CanvasCaptureMediaStreamTrack).requestFrame?.();
      });
    }
    if (signal.aborted || failedToPlay) throw new Error("No live video");
    video.addEventListener("leavepictureinpicture", close, events);
    await video.requestPictureInPicture();
    if (signal.aborted) {
      exit();
      return inline;
    }
    track.addEventListener("ended", close, events);
    video.addEventListener("error", close, events);
    if (failedToPlay) throw new Error("Live video interrupted");
    void playing.catch(() => {
      if (!signal.aborted && !lifetime.signal.aborted) close();
    });
    return { kind: "video", sync: mediaControls(video, controls) };
  } catch {
    release();
    return inline;
  }
}

/** Called directly by the user gesture. Document PiP provides our own
 * controls on desktop. Android Chrome uses the native video path. */
export async function openDestination(
  canvas: HTMLCanvasElement,
  controls: WindowOptions,
): Promise<Destination> {
  const { signal, close } = controls;
  const api = (window as Window & { documentPictureInPicture?: DocumentPiP })
    .documentPictureInPicture;
  if (api?.requestWindow) {
    try {
      const target = await api.requestWindow({ width: 400, height: 330 });
      if (signal.aborted || target.closed) {
        target.close();
        return inline;
      }
      target.addEventListener("pagehide", close, { once: true, signal });
      signal.addEventListener(
        "abort",
        () => {
          if (!target.closed) target.close();
        },
        { once: true },
      );
      return { kind: "document", window: target };
    } catch {
      /* A browser can deny document windows but allow video. */
    }
  }
  if (
    !signal.aborted &&
    document.pictureInPictureEnabled &&
    typeof canvas.captureStream === "function"
  ) {
    try {
      return await openVideo(canvas, controls);
    } catch {
      /* Capture or a permission policy may be unavailable. */
    }
  }
  return inline;
}
