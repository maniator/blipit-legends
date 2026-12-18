import { mediaControls, type WindowOptions } from "./mediaControls";

export type Destination =
  | { kind: "document"; window: Window }
  | { kind: "video"; sync: (paused: boolean) => void }
  | { kind: "inline" };

type DocumentPiP = {
  requestWindow(options: { width: number; height: number }): Promise<Window>;
};

type CaptureOptions = WindowOptions & { drawFrame: () => void };

const inline: Destination = { kind: "inline" };

/** A newly captured canvas has no video track metadata until its first
 * frame. Request PiP as soon as the track is ready, without waiting on
 * playback (which itself can be delayed until the tab is visible). */
async function openVideo(
  canvas: HTMLCanvasElement,
  controls: CaptureOptions,
): Promise<Destination> {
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
        // A delayed Document PiP rejection can leave a paused canvas with
        // no future paints. Publish its current frame after capture attaches.
        controls.drawFrame();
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

async function openDocument(
  api: DocumentPiP,
  { signal, close }: WindowOptions,
): Promise<Destination> {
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
}

/** Platform only breaks ties between supported APIs. Use native video on
 * Android, and prefer the interactive Document PiP controls on desktop. */
function preferVideo() {
  const { userAgentData } = navigator as Navigator & { userAgentData?: { platform?: string } };
  return userAgentData?.platform === "Android" || /\bAndroid\b/i.test(navigator.userAgent);
}

/** Start the first supported request directly in the user gesture. */
export async function openDestination(
  canvas: HTMLCanvasElement,
  controls: CaptureOptions,
): Promise<Destination> {
  const api = (window as Window & { documentPictureInPicture?: DocumentPiP })
    .documentPictureInPicture;
  const requests: Array<() => Promise<Destination>> = [];
  if (api?.requestWindow) requests.push(() => openDocument(api, controls));
  if (document.pictureInPictureEnabled && typeof canvas.captureStream === "function") {
    const capture = () => openVideo(canvas, controls);
    if (requests.length && preferVideo()) requests.unshift(capture);
    else requests.push(capture);
  }
  for (const request of requests) {
    if (controls.signal.aborted) break;
    try {
      const destination = await request();
      if (destination.kind !== "inline") return destination;
    } catch {
      // Permission policies may allow one kind of window but deny the other.
    }
  }
  return inline;
}
