import { act, renderHook } from "@testing-library/react";
import { existsSync } from "node:fs";
import path from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { silentRecording } from "./backgroundPlayer";
import { useLockScreen } from "./useLockScreen";

/** A media element as browsers behave: events arrive later, and play can be refused. */
class FakeAudio extends EventTarget {
  static all: FakeAudio[] = [];
  static refuses = false;
  loop = false;
  muted = false;
  volume = 1;
  paused = true;
  unloaded = false;
  constructor(readonly src: string) {
    super();
    FakeAudio.all.push(this);
  }
  play() {
    if (FakeAudio.refuses) return Promise.reject(new DOMException("", "NotAllowedError"));
    if (this.paused) this.change(false);
    return Promise.resolve();
  }
  pause() {
    if (!this.paused) this.change(true);
  }
  /** Also what the phone does for a call. */
  change(paused: boolean) {
    this.paused = paused;
    queueMicrotask(() => this.dispatchEvent(new Event(paused ? "pause" : "play")));
  }
  removeAttribute() {
    this.unloaded = true;
  }
  load() {}
}

const handlers: Record<string, (() => void) | null> = {};
const media = {
  metadata: null as { title: string; artist: string; artwork: { src: string }[] } | null,
  playbackState: "none",
  setActionHandler: (action: string, handler: (() => void) | null) => {
    handlers[action] = handler;
  },
  setPositionState: vi.fn(),
};

const text = { title: "Kites 4, Foxes 3", detail: "Top of the 8th, 0 outs" };

const listen = (first: { playsUnseen?: boolean; floating?: boolean; paused?: boolean } = {}) => {
  const onPausedChange = vi.fn();
  const initialProps = {
    playsUnseen: true,
    floating: false,
    paused: false,
    onPausedChange,
    text,
    ...first,
  };
  const hook = renderHook(useLockScreen, { initialProps });
  let props = initialProps;
  const change = async (next: Partial<typeof initialProps>) => {
    props = { ...props, ...next };
    await act(async () => hook.rerender(props));
  };
  return { ...hook, change, onPausedChange, audio: () => FakeAudio.all[FakeAudio.all.length - 1] };
};
const settle = () => act(async () => {});

beforeEach(() => {
  FakeAudio.all = [];
  FakeAudio.refuses = false;
  Object.assign(media, { metadata: null, playbackState: "none" });
  vi.stubGlobal("Audio", FakeAudio);
  vi.stubGlobal(
    "MediaMetadata",
    class {
      constructor(init: object) {
        Object.assign(this, init);
      }
    },
  );
  Object.defineProperty(navigator, "mediaSession", { configurable: true, value: media });
});
afterEach(() => {
  vi.unstubAllGlobals();
  Reflect.deleteProperty(navigator, "mediaSession");
});

describe("useLockScreen", () => {
  it("plays something the phone counts as media, for as long as radio does", async () => {
    const { audio, change } = listen();
    await settle();
    // Chrome stops muted sound in the background and ignores anything up to five seconds.
    expect(audio()).toMatchObject({ paused: false, loop: true, muted: false, volume: 1 });
    expect(silentRecording().size).toBeGreaterThan(5 * 8000);
    await change({ playsUnseen: false });
    expect(audio()).toMatchObject({ paused: true, unloaded: true });
    expect(media).toMatchObject({ metadata: null, playbackState: "none" });
    expect(handlers).toMatchObject({ play: null, pause: null });
  });

  it("shows the score, and what changes", async () => {
    const { change } = listen();
    expect(media.metadata).toMatchObject({ title: text.title, artist: text.detail });
    await change({ text: { ...text, detail: "Your call: bunt?" } });
    expect(media.metadata).toMatchObject({ title: text.title, artist: "Your call: bunt?" });
  });

  it("shows pictures that are really there", () => {
    listen();
    const pictures = media.metadata!.artwork.map(({ src }) =>
      path.resolve(__dirname, "../../../../public", `.${src}`),
    );
    expect(pictures).toHaveLength(2);
    expect(pictures.filter((file) => !existsSync(file))).toEqual([]);
  });

  it("pauses and plays the game from the lock screen", async () => {
    const { audio, change, onPausedChange } = listen();
    await settle();
    handlers.pause!();
    expect(onPausedChange).toHaveBeenLastCalledWith(true);
    await change({ paused: true });
    expect(audio().paused).toBe(true);
    expect(media.playbackState).toBe("paused");
    handlers.play!();
    expect(onPausedChange).toHaveBeenLastCalledWith(false);
    await change({ paused: false });
    expect(audio().paused).toBe(false);
    expect(media.playbackState).toBe("playing");
    expect(onPausedChange).toHaveBeenCalledTimes(2);
  });

  it("pauses the game for a phone call and goes on afterwards", async () => {
    const { audio, change, onPausedChange } = listen();
    await settle();
    audio().change(true);
    await settle();
    expect(onPausedChange).toHaveBeenLastCalledWith(true);
    await change({ paused: true });
    audio().change(false);
    await settle();
    expect(onPausedChange).toHaveBeenLastCalledWith(false);
    await change({ paused: false });
    expect(audio().paused).toBe(false);
    expect(onPausedChange).toHaveBeenCalledTimes(2);
  });

  it("does not mistake the viewer's own quick pause and play for a call", async () => {
    const { rerender, onPausedChange } = listen();
    await settle();
    const props = { playsUnseen: true, floating: false, onPausedChange, text };
    act(() => rerender({ ...props, paused: true }));
    act(() => rerender({ ...props, paused: false }));
    await settle();
    expect(onPausedChange).not.toHaveBeenCalled();
  });

  it("tries again at the next tap where the browser refuses at first", async () => {
    FakeAudio.refuses = true;
    const { audio } = listen();
    await settle();
    expect(audio().paused).toBe(true);
    FakeAudio.refuses = false;
    window.dispatchEvent(new Event("click"));
    expect(audio().paused).toBe(false);
  });

  it("leaves a refused recording alone once radio is over", async () => {
    FakeAudio.refuses = true;
    const { audio, change } = listen();
    await settle();
    const refused = audio();
    await change({ playsUnseen: false });
    FakeAudio.refuses = false;
    window.dispatchEvent(new Event("click"));
    expect(refused.paused).toBe(true);
  });

  it("stays quiet while radio starts, stops and starts again on a paused game", async () => {
    const { audio, change, onPausedChange } = listen({ paused: true });
    await change({ playsUnseen: false });
    await change({ playsUnseen: true });
    expect(FakeAudio.all.map(({ paused }) => paused)).toEqual([true, true]);
    await change({ paused: false });
    expect(audio().paused).toBe(false);
    expect(onPausedChange).not.toHaveBeenCalled();
  });

  it("gives a floating window its button, without playing on when it closes", async () => {
    const { change, onPausedChange } = listen({ playsUnseen: false, floating: true });
    expect(FakeAudio.all).toHaveLength(0);
    handlers.pause!();
    expect(onPausedChange).toHaveBeenLastCalledWith(true);
    // Radio takes over and gives way again while the window stays open.
    await change({ playsUnseen: true });
    await change({ playsUnseen: false });
    expect(handlers.pause).not.toBeNull();
    await change({ floating: false });
    expect(handlers.pause).toBeNull();
  });
});
