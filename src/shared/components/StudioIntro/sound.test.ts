import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createIntroSound } from "./sound";

const makeContext = (state: AudioContextState) => {
  const sources: { start: ReturnType<typeof vi.fn>; stop: ReturnType<typeof vi.fn> }[] = [];
  const level = {
    connect: vi.fn(),
    gain: { value: 1, setValueAtTime: vi.fn(), linearRampToValueAtTime: vi.fn() },
  };
  const context = {
    state,
    currentTime: 10,
    destination: {},
    resume: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
    decodeAudioData: vi.fn().mockResolvedValue({ duration: 4.8 }),
    createGain: () => level,
    createBufferSource: () => {
      const source = { connect: vi.fn(), start: vi.fn(), stop: vi.fn() };
      sources.push(source);
      return source;
    },
  };
  const create = vi.fn(() => context);
  vi.stubGlobal("AudioContext", create);
  return { context, sources, level, create };
};
const loaded = () => vi.advanceTimersByTimeAsync(0);
const download = vi.fn();

describe("the intro's sound", () => {
  beforeEach(() => {
    vi.useFakeTimers();
    localStorage.clear();
    download
      .mockReset()
      .mockResolvedValue({ ok: true, arrayBuffer: async () => new ArrayBuffer(1) });
    vi.stubGlobal("fetch", download);
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("starts where the picture is once it has loaded", async () => {
    const { sources } = makeContext("running");
    const sound = createIntroSound();
    sound.follow(0);
    expect(sources).toHaveLength(0);
    await loaded();
    sound.follow(0.4);
    expect(sources).toHaveLength(1);
    expect(sources[0]!.start).toHaveBeenCalledWith(0, 0.4);
  });

  it("plays on while in step, and gets back in step after a hold-up", async () => {
    const { context, sources } = makeContext("running");
    const sound = createIntroSound();
    sound.follow(0);
    await loaded();
    sound.follow(0);
    context.currentTime += 0.5;
    sound.follow(0.45);
    expect(sources).toHaveLength(1);
    context.currentTime += 1;
    sound.follow(0.6);
    expect(sources[0]!.stop).toHaveBeenCalled();
    expect(sources[1]!.start).toHaveBeenCalledWith(0, 0.6);
  });

  it("stops for a tab in the background, and goes on afterwards", async () => {
    const { sources } = makeContext("running");
    const sound = createIntroSound();
    sound.follow(0);
    await loaded();
    sound.follow(0);
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    sound.pause();
    expect(sources[0]!.stop).toHaveBeenCalled();
    sound.follow(0.1);
    expect(sources).toHaveLength(1);
    hidden.mockRestore();
    sound.follow(0.1);
    expect(sources[1]!.start).toHaveBeenCalledWith(0, 0.1);
  });

  it("falls silent on a device that can't keep in step", async () => {
    const { context, sources, level } = makeContext("running");
    const sound = createIntroSound();
    sound.follow(0);
    await loaded();
    for (let i = 0; i < 10; i++) {
      sound.follow(i / 10);
      context.currentTime += 0.5;
    }
    expect(sources).toHaveLength(4);
    expect(level.gain.linearRampToValueAtTime).toHaveBeenCalledOnce();
  });

  it("downloads and plays nothing where the browser wants a tap first", async () => {
    const { sources } = makeContext("suspended");
    const sound = createIntroSound();
    sound.follow(0);
    await loaded();
    sound.follow(0.1);
    expect(download).not.toHaveBeenCalled();
    expect(sources).toHaveLength(0);
  });

  it("follows the game's music volume", () => {
    localStorage.setItem("alertVolume", "0.3");
    expect(makeContextAndSound().level.gain.value).toBe(0.3);
    localStorage.setItem("alertVolume", "0");
    expect(makeContextAndSound().create).not.toHaveBeenCalled();
    localStorage.setItem("alertVolume", "nonsense");
    expect(makeContextAndSound().level.gain.value).toBe(1);
  });

  it("stays silent when the file can't be loaded or the browser has no sound", async () => {
    download.mockRejectedValue(new Error("offline"));
    const { sources } = makeContext("running");
    const sound = createIntroSound();
    sound.follow(0);
    await loaded();
    sound.follow(0.1);
    expect(sources).toHaveLength(0);
    vi.stubGlobal("AudioContext", () => {
      throw new Error("no sound here");
    });
    expect(() => createIntroSound().follow(0)).not.toThrow();
  });

  it("fades out and closes when the intro ends", async () => {
    const { context, sources, level } = makeContext("running");
    const sound = createIntroSound();
    sound.follow(0);
    await loaded();
    sound.stop();
    sound.follow(0.2);
    expect(sources).toHaveLength(0);
    expect(level.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0, 10.2);
    vi.advanceTimersByTime(300);
    expect(context.close).toHaveBeenCalledOnce();
  });
});

const makeContextAndSound = () => {
  const made = makeContext("running");
  createIntroSound();
  return made;
};
