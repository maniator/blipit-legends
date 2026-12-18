import { afterEach, describe, expect, it, vi } from "vitest";

import { openDestination } from "./destination";

function nativeVideo() {
  const canvas = document.createElement("canvas");
  const stop = vi.fn();
  const track = Object.assign(new EventTarget(), { stop });
  const stream = { getTracks: () => [track], getVideoTracks: () => [track] };
  canvas.captureStream = vi.fn(() => stream) as unknown as typeof canvas.captureStream;
  const video = document.createElement("video");
  Object.defineProperty(video, "srcObject", { configurable: true, writable: true, value: null });
  const create = document.createElement.bind(document);
  vi.spyOn(document, "createElement").mockImplementation((tag) =>
    tag === "video" ? video : create(tag),
  );
  const request = vi.fn(async () => ({}) as PictureInPictureWindow);
  const exit = vi.fn(async () => {});
  Object.defineProperties(document, {
    pictureInPictureEnabled: { configurable: true, value: true },
    exitPictureInPicture: { configurable: true, value: exit },
    pictureInPictureElement: {
      configurable: true,
      get: () => (request.mock.calls.length ? video : null),
    },
  });
  Object.defineProperty(video, "readyState", { configurable: true, value: 1 });
  Object.assign(video, {
    requestPictureInPicture: request,
    play: vi.fn(async () => {}),
    pause: vi.fn(),
  });
  const handlers = new Map<MediaSessionAction, MediaSessionActionHandler | null>();
  const mediaSession = {
    playbackState: "none",
    setActionHandler: (key: MediaSessionAction, handler: MediaSessionActionHandler | null) =>
      handlers.set(key, handler),
  };
  Object.defineProperty(navigator, "mediaSession", { configurable: true, value: mediaSession });
  return { canvas, video, request, exit, stop, track, handlers, mediaSession };
}

function options() {
  const controller = new AbortController();
  return {
    signal: controller.signal,
    controller,
    close: vi.fn(() => controller.abort()),
    setPaused: vi.fn(),
    drawFrame: vi.fn(),
  };
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  for (const name of ["pictureInPictureEnabled", "pictureInPictureElement", "exitPictureInPicture"])
    Reflect.deleteProperty(document, name);
  Reflect.deleteProperty(navigator, "mediaSession");
  Reflect.deleteProperty(navigator, "userAgentData");
});

describe("floating broadcast destination", () => {
  it("uses a silent video and native media controls without adding audio", async () => {
    const { canvas, video, request, stop, handlers, mediaSession, exit } = nativeVideo();
    const controls = options();
    const destination = await openDestination(canvas, controls);
    expect(destination.kind).toBe("video");
    expect(request).toHaveBeenCalledTimes(1);
    expect(video.muted).toBe(true);
    expect(video.playsInline).toBe(true);
    video.dispatchEvent(new Event("play"));
    expect(controls.setPaused).not.toHaveBeenCalled();
    handlers.get("pause")?.({ action: "pause" });
    handlers.get("play")?.({ action: "play" });
    expect(controls.setPaused.mock.calls).toEqual([[true], [false]]);
    if (destination.kind === "video") destination.sync(true);
    expect(mediaSession.playbackState).toBe("paused");
    controls.controller.abort();
    expect(exit).toHaveBeenCalledTimes(1);
    expect(video.srcObject).toBeNull();
    expect(stop).toHaveBeenCalledTimes(1);
    expect(handlers.get("play")).toBeNull();
    expect(mediaSession.playbackState).toBe("none");
  });
  it("waits for stream metadata, not the play promise, before requesting PiP", async () => {
    const { canvas, video, request } = nativeVideo();
    Object.defineProperty(video, "readyState", { value: 0 });
    video.play = vi.fn(() => new Promise<void>(() => {}));
    const controls = options();
    const pending = openDestination(canvas, controls);
    expect(request).not.toHaveBeenCalled();
    video.dispatchEvent(new Event("loadedmetadata"));
    expect((await pending).kind).toBe("video");
    controls.controller.abort();
  });
  it("restores only a game that the native video interruption actually paused", async () => {
    const { canvas, video, mediaSession } = nativeVideo();
    const controls = options();
    const player = await openDestination(canvas, controls);
    if (player.kind !== "video") throw new Error("Expected a video destination");
    player.sync(true);
    video.dispatchEvent(new Event("pause"));
    video.dispatchEvent(new Event("play"));
    expect(controls.setPaused).not.toHaveBeenCalled();
    expect(mediaSession.playbackState).toBe("paused");

    player.sync(false);
    video.dispatchEvent(new Event("pause"));
    player.sync(true);
    video.dispatchEvent(new Event("play"));
    expect(controls.setPaused.mock.calls).toEqual([[true], [false]]);
    controls.controller.abort();
  });
  it("honors an explicit media pause during interruption and ignores stale controls", async () => {
    const { canvas, video, handlers } = nativeVideo();
    const controls = options();
    const player = await openDestination(canvas, controls);
    if (player.kind !== "video") throw new Error("Expected a video destination");
    player.sync(false);
    video.dispatchEvent(new Event("pause"));
    player.sync(true);
    handlers.get("pause")?.({ action: "pause" });
    controls.setPaused.mockClear();
    video.dispatchEvent(new Event("play"));
    expect(controls.setPaused).not.toHaveBeenCalled();
    const oldPlay = handlers.get("play");
    controls.controller.abort();
    oldPlay?.({ action: "play" });
    expect(controls.setPaused).not.toHaveBeenCalled();
  });
  it("tears down denied requests and uses the in-app view", async () => {
    const { canvas, request, stop } = nativeVideo();
    request.mockRejectedValueOnce(new DOMException("denied", "NotAllowedError"));
    const controls = options();
    expect((await openDestination(canvas, controls)).kind).toBe("inline");
    expect(stop).toHaveBeenCalledExactlyOnceWith();
    controls.controller.abort();
    expect(stop).toHaveBeenCalledTimes(1);
  });
  it("closes on native dismissal and ignores old event listeners", async () => {
    const { canvas, video, stop } = nativeVideo();
    const controls = options();
    await openDestination(canvas, controls);
    video.dispatchEvent(new Event("leavepictureinpicture"));
    video.dispatchEvent(new Event("leavepictureinpicture"));
    expect(controls.close).toHaveBeenCalledTimes(1);
    expect(stop).toHaveBeenCalledTimes(1);
  });
  it("never requests PiP after cancellation during video setup", async () => {
    const { canvas, video, request, stop } = nativeVideo();
    Object.defineProperty(video, "readyState", { value: 0 });
    const controls = options();
    const pending = openDestination(canvas, controls);
    controls.controller.abort();
    video.dispatchEvent(new Event("loadedmetadata"));
    await pending;
    expect(request).not.toHaveBeenCalled();
    expect(stop).toHaveBeenCalledTimes(1);
  });
  it("prefers a custom document where supported and releases on pagehide", async () => {
    const { canvas, request } = nativeVideo();
    const target = Object.assign(new EventTarget(), {
      close: vi.fn(),
      document: document.implementation.createHTMLDocument(),
    });
    vi.stubGlobal("documentPictureInPicture", { requestWindow: vi.fn(async () => target) });
    const controls = options();
    expect(await openDestination(canvas, controls)).toMatchObject({
      kind: "document",
      window: target,
    });
    expect(request).not.toHaveBeenCalled();
    target.dispatchEvent(new Event("pagehide"));
    expect(controls.close).toHaveBeenCalledTimes(1);
  });
  it.each(["platform", "user agent"])(
    "prefers native Android video by %s when both APIs exist",
    async (source) => {
      const { canvas, request } = nativeVideo();
      const requestWindow = vi.fn();
      vi.stubGlobal("documentPictureInPicture", { requestWindow });
      if (source === "platform")
        Object.defineProperty(navigator, "userAgentData", {
          configurable: true,
          value: { platform: "Android" },
        });
      else
        vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Mozilla/5.0 (Linux; Android 14)");
      const controls = options();
      expect((await openDestination(canvas, controls)).kind).toBe("video");
      expect(request).toHaveBeenCalledOnce();
      expect(requestWindow).not.toHaveBeenCalled();
      controls.controller.abort();
    },
  );
  it("releases denied Android capture before trying Document PiP", async () => {
    const { canvas, request, stop } = nativeVideo();
    vi.spyOn(navigator, "userAgent", "get").mockReturnValue("Android");
    request.mockRejectedValueOnce(new DOMException("denied", "NotAllowedError"));
    const target = Object.assign(new EventTarget(), { close: vi.fn() });
    const requestWindow = vi.fn(async () => target);
    vi.stubGlobal("documentPictureInPicture", { requestWindow });
    const controls = options();
    expect((await openDestination(canvas, controls)).kind).toBe("document");
    expect(stop).toHaveBeenCalledBefore(requestWindow);
    controls.controller.abort();
    expect(target.close).toHaveBeenCalledOnce();
  });
  it("closes an asynchronous document after unmount", async () => {
    const target = { close: vi.fn() };
    vi.stubGlobal("documentPictureInPicture", { requestWindow: vi.fn(async () => target) });
    const controls = options();
    const pending = openDestination(document.createElement("canvas"), controls);
    controls.controller.abort();
    await pending;
    expect(target.close).toHaveBeenCalledTimes(1);
  });
  it("tries video after document denial and falls back when APIs are missing", async () => {
    const controls = options();
    expect((await openDestination(document.createElement("canvas"), controls)).kind).toBe("inline");
    const { canvas, video } = nativeVideo();
    Object.defineProperty(video, "readyState", { value: 0 });
    controls.drawFrame.mockImplementation(() => video.dispatchEvent(new Event("loadedmetadata")));
    vi.stubGlobal("documentPictureInPicture", {
      requestWindow: vi.fn(async () => {
        throw new Error("denied");
      }),
    });
    expect((await openDestination(canvas, controls)).kind).toBe("video");
    expect(controls.drawFrame).toHaveBeenCalledOnce();
    expect(canvas.captureStream).toHaveBeenCalledBefore(controls.drawFrame);
    controls.controller.abort();
  });
});
