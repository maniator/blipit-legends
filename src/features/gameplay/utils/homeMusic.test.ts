import { HOME_MELODY_NOTES } from "@feat/gameplay/utils/homeMusicNotes";
import { readFileSync } from "node:fs";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { setAlertVolume, startHomeScreenMusic, stopHomeScreenMusic } from "./announce";
import { HOME_THEME_CARRY_ON_FADE_SEC, HOME_THEME_WAIT_MS } from "./homeMusic";
import { findThemePlace, leaveThemePlace, THEME_PLACE_KEPT_MS } from "./themePlace";

const THEME_URL = "/assets/main-theme-1a2b.mp3";
const THEME_SECONDS = 72;

const param = () => ({
  value: 1,
  setValueAtTime: vi.fn(),
  linearRampToValueAtTime: vi.fn(),
  cancelAndHoldAtTime: vi.fn(),
});
const makeContext = (state: AudioContextState = "running") => {
  const source = { buffer: null as unknown, loop: false, connect: vi.fn(), start: vi.fn() };
  return {
    source,
    state,
    currentTime: 0,
    destination: {},
    onstatechange: null as (() => void) | null,
    createGain: vi.fn(() => ({ connect: vi.fn(), gain: param() })),
    createOscillator: vi.fn(() => ({
      connect: vi.fn(),
      frequency: { value: 0 },
      start: vi.fn(),
      stop: vi.fn(),
    })),
    createBufferSource: vi.fn(() => source),
    decodeAudioData: vi.fn().mockResolvedValue({ duration: THEME_SECONDS }),
    resume: vi.fn().mockResolvedValue(undefined),
    suspend: vi.fn().mockResolvedValue(undefined),
    close: vi.fn().mockResolvedValue(undefined),
  };
};
let ctx: ReturnType<typeof makeContext>;
const use = (next: ReturnType<typeof makeContext>) => {
  ctx = next;
  vi.stubGlobal(
    "AudioContext",
    vi.fn(() => ctx),
  );
};
const settle = () => vi.advanceTimersByTimeAsync(0);
const setHidden = (hidden: boolean) => {
  vi.spyOn(document, "hidden", "get").mockReturnValue(hidden);
  document.dispatchEvent(new Event("visibilitychange"));
};

beforeEach(() => {
  sessionStorage.clear();
  vi.useFakeTimers();
  vi.stubGlobal(
    "fetch",
    vi.fn(async () => new Response("mp3")),
  );
  use(makeContext());
  setAlertVolume(0.7);
});
afterEach(() => {
  stopHomeScreenMusic();
  setAlertVolume(1);
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("recorded main theme", () => {
  it("plays the recording in a loop, at the music volume", async () => {
    startHomeScreenMusic(THEME_URL);
    await settle();
    expect(fetch).toHaveBeenCalledExactlyOnceWith(THEME_URL);
    expect(ctx.source).toMatchObject({ buffer: { duration: THEME_SECONDS }, loop: true });
    expect(ctx.source.start).toHaveBeenCalledOnce();
    expect(ctx.createOscillator).not.toHaveBeenCalled();
    const master = ctx.createGain.mock.results[0].value;
    expect(master.gain.linearRampToValueAtTime).toHaveBeenCalledWith(0.7, expect.any(Number));
  });

  it.each([
    ["the device is offline", () => vi.mocked(fetch).mockRejectedValue(new TypeError("offline"))],
    [
      "the file is missing",
      () => vi.mocked(fetch).mockResolvedValue(new Response("", { status: 404 })),
    ],
    [
      "the file can't be read",
      () => ctx.decodeAudioData.mockRejectedValue(new Error("not a sound")),
    ],
  ])("plays the simple version when %s", async (_, breakIt) => {
    breakIt();
    startHomeScreenMusic(THEME_URL);
    await settle();
    expect(ctx.source.start).not.toHaveBeenCalled();
    expect(ctx.createOscillator).toHaveBeenCalled();
  });

  it("plays the simple version on a very slow connection", async () => {
    vi.mocked(fetch).mockReturnValue(new Promise(() => {}));
    startHomeScreenMusic(THEME_URL);
    await vi.advanceTimersByTimeAsync(HOME_THEME_WAIT_MS - 1);
    expect(ctx.createOscillator).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(ctx.createOscillator).toHaveBeenCalled();
  });

  it("waits to be seen when it opens in a background tab", async () => {
    setHidden(true);
    startHomeScreenMusic(THEME_URL);
    await settle();
    expect(ctx.suspend).toHaveBeenCalled();
    expect(fetch).not.toHaveBeenCalled();
    ctx.state = "suspended";
    setHidden(false);
    expect(ctx.resume).toHaveBeenCalledOnce();
    ctx.state = "running";
    ctx.onstatechange?.();
    await settle();
    expect(ctx.source.start).toHaveBeenCalledOnce();
  });

  it("comes back on a tap when the phone kept the sound stopped", async () => {
    startHomeScreenMusic(THEME_URL);
    await settle();
    ctx.state = "suspended";
    ctx.resume.mockClear();
    document.dispatchEvent(new Event("click"));
    expect(ctx.resume).toHaveBeenCalledOnce();
  });

  it("downloads nothing until the browser lets music play", async () => {
    use(makeContext("suspended"));
    startHomeScreenMusic(THEME_URL);
    await settle();
    expect(fetch).not.toHaveBeenCalled();
    ctx.state = "running";
    ctx.onstatechange?.();
    await settle();
    expect(ctx.source.start).toHaveBeenCalledOnce();
  });

  it("stays silent when a game starts, or music is muted, while it loads", async () => {
    startHomeScreenMusic(THEME_URL);
    stopHomeScreenMusic();
    await settle();
    expect(ctx.source.start).not.toHaveBeenCalled();
    expect(ctx.createOscillator).not.toHaveBeenCalled();
  });

  it("pauses out of sight and carries on where it was", async () => {
    startHomeScreenMusic(THEME_URL);
    await settle();
    setHidden(true);
    expect(ctx.suspend).toHaveBeenCalledOnce();
    ctx.resume.mockClear();
    ctx.state = "suspended";
    setHidden(false);
    expect(ctx.resume).toHaveBeenCalledOnce();
    ctx.state = "running";
    ctx.onstatechange?.();
    await settle();
    expect(ctx.source.start).toHaveBeenCalledOnce();
  });

  it("leaves the sound alone once it has stopped", async () => {
    startHomeScreenMusic(THEME_URL);
    await settle();
    stopHomeScreenMusic();
    setHidden(true);
    expect(ctx.suspend).not.toHaveBeenCalled();
  });
});

describe("from one page to the next", () => {
  const leavePage = () => window.dispatchEvent(new Event("pagehide"));

  it("carries on where the last page left it, however often it has looped", async () => {
    startHomeScreenMusic(THEME_URL);
    await settle();
    expect(ctx.source.start).toHaveBeenLastCalledWith(0, 0);
    ctx.currentTime = THEME_SECONDS + 20;
    leavePage();
    stopHomeScreenMusic();

    use(makeContext());
    startHomeScreenMusic(THEME_URL);
    await settle();
    expect(ctx.source.start).toHaveBeenLastCalledWith(0, 20);
    const master = ctx.createGain.mock.results[0].value;
    expect(master.gain.linearRampToValueAtTime).toHaveBeenCalledWith(
      0.7,
      HOME_THEME_CARRY_ON_FADE_SEC,
    );
    ctx.currentTime = 5;
    leavePage();
    expect(findThemePlace()).toEqual({ url: THEME_URL, seconds: 25 });
  });

  it("keeps the place through a page where the browser held the sound back", () => {
    leaveThemePlace({ url: THEME_URL, seconds: 20 });
    use(makeContext("suspended"));
    startHomeScreenMusic(THEME_URL);
    leavePage();
    expect(findThemePlace()?.seconds).toBe(20);
  });

  it("leaves no place from a page that never made a sound", () => {
    use(makeContext("suspended"));
    startHomeScreenMusic(THEME_URL);
    leavePage();
    expect(findThemePlace()).toBeNull();
  });

  it("says when the browser first lets it play", () => {
    use(makeContext("suspended"));
    const onFirstSound = vi.fn();
    startHomeScreenMusic(THEME_URL, onFirstSound);
    expect(onFirstSound).not.toHaveBeenCalled();
    ctx.state = "running";
    ctx.onstatechange?.();
    ctx.onstatechange?.();
    expect(onFirstSound).toHaveBeenCalledOnce();
  });

  it("starts over after a while away", async () => {
    leaveThemePlace({ url: THEME_URL, seconds: 20 });
    vi.setSystemTime(Date.now() + THEME_PLACE_KEPT_MS);
    startHomeScreenMusic(THEME_URL);
    await settle();
    expect(ctx.source.start).toHaveBeenLastCalledWith(0, 0);
  });

  it("catches up when the browser brings back a page it had kept", async () => {
    startHomeScreenMusic(THEME_URL);
    await settle();
    const old = ctx;
    use(makeContext());
    window.dispatchEvent(Object.assign(new Event("pageshow"), { persisted: true }));
    expect(old.close).toHaveBeenCalled();
    // Chrome tells the page being left only now.
    leaveThemePlace({ url: THEME_URL, seconds: 40 });
    await settle();
    expect(ctx.source.start).toHaveBeenLastCalledWith(0, 40);
  });

  it.each(["not json", "{}", "null", '{"seconds":5}'])("ignores a broken note: %s", (note) => {
    sessionStorage.setItem("mainTheme", note);
    expect(findThemePlace()).toBeNull();
  });

  it("leaves nothing behind once it has stopped, as during a game", async () => {
    startHomeScreenMusic(THEME_URL);
    await settle();
    stopHomeScreenMusic();
    leavePage();
    expect(findThemePlace()).toBeNull();
  });
});

it("the orchestra's score keeps the original tune, note for note", () => {
  const score = readFileSync("scripts/music/score.py", "utf8");
  const melody = /^MELODY = \[([\s\S]*?)^\]/m.exec(score)?.[1] ?? "";
  const played = [...melody.matchAll(/\(([\d.]+), [\d.]+, (\d+)\)/g)].map((note) => [
    Number(note[1]),
    Number(note[2]),
  ]);
  expect(played).toEqual(
    HOME_MELODY_NOTES.map(([hz, beat]) => [beat, Math.round(69 + 12 * Math.log2(hz / 440))]),
  );
});
