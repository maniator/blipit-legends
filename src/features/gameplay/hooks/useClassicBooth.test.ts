import type { PlayEvent, State } from "@feat/gameplay/context/index";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeState } from "@test/testHelpers";

import { useClassicBooth } from "./useClassicBooth";

const mocks = vi.hoisted(() => ({
  open: vi.fn(),
  suppress: vi.fn(),
  talking: vi.fn(),
  events: [] as PlayEvent[],
}));
vi.mock("@blipit/broadcast/booth/classic", () => ({ openClassicBooth: mocks.open }));
vi.mock("@feat/gameplay/utils/announce", () => ({
  setAnnouncementsSuppressed: mocks.suppress,
  setBoothTalking: mocks.talking,
}));
vi.mock("@feat/gameplay/context/index", async (original) => ({
  ...(await original<object>()),
  usePlayEvents: () => mocks.events,
}));

const makeBooth = () => ({
  open: vi.fn(),
  call: vi.fn(),
  hush: vi.fn(),
  setPaused: vi.fn(),
  setVolume: vi.fn(),
  dispose: vi.fn(),
});
const event = (seq: number, kind: "pitch" | "session" = "pitch") => ({ seq, kind }) as PlayEvent;
const gameOf = (gameInstanceId: string): State => makeState({ gameInstanceId });
const start = {
  active: true,
  state: gameOf("one"),
  volume: 0.5,
  speed: 700,
  quick: false,
  paused: false,
};
const settle = () => act(async () => void (await vi.advanceTimersByTimeAsync(50)));
const browserSpeaks = () => mocks.suppress.mock.lastCall?.[0] !== true;

let booth: ReturnType<typeof makeBooth>;
beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  mocks.events = [event(3)];
  booth = makeBooth();
  mocks.open.mockResolvedValue(booth);
});
afterEach(() => void vi.useRealTimers());

const setUp = (first: Partial<typeof start> = {}) => {
  const view = renderHook((props: typeof start) => useClassicBooth(props), {
    initialProps: { ...start, ...first },
  });
  return { ...view, change: (next: Partial<typeof start>) => view.rerender({ ...start, ...next }) };
};

describe("useClassicBooth", () => {
  it("has the recordings call the game, and the browser's voice stay silent", async () => {
    const { change, unmount } = setUp();
    expect(mocks.talking).toHaveBeenLastCalledWith(true);
    await settle();
    expect(booth.open).toHaveBeenCalledTimes(1);
    expect(booth.setVolume).toHaveBeenLastCalledWith(0.5);
    expect(browserSpeaks()).toBe(false);
    // What happened before the announcer arrived is not called.
    expect(booth.call).not.toHaveBeenCalled();
    mocks.events = [event(3), event(4)];
    change({});
    expect(booth.call).toHaveBeenLastCalledWith([event(4)], "full");
    mocks.events = [event(4), event(5), event(6)];
    change({ speed: 150, quick: true });
    expect(booth.call).toHaveBeenLastCalledWith([event(5), event(6)], "quick");
    change({ paused: true, volume: 1 });
    expect(booth.setPaused).toHaveBeenLastCalledWith(true);
    expect(booth.setVolume).toHaveBeenLastCalledWith(1);
    unmount();
    expect(booth.dispose).toHaveBeenCalled();
    expect(mocks.talking).toHaveBeenLastCalledWith(false);
  });

  it("fetches nothing while the announcer is turned off", async () => {
    const { change } = setUp({ active: false });
    await settle();
    expect(mocks.open).not.toHaveBeenCalled();
    expect(mocks.suppress).not.toHaveBeenCalled();
    change({ active: true });
    await settle();
    expect(booth.open).toHaveBeenCalledTimes(1);
  });

  it("stays silent on Instant, without another voice taking over", async () => {
    const { change } = setUp();
    await settle();
    mocks.events = [event(4)];
    change({ speed: 0 });
    expect(booth.hush).toHaveBeenCalled();
    expect(booth.call).not.toHaveBeenCalled();
    expect(browserSpeaks()).toBe(false);
  });

  it.each([
    ["there are no recordings", () => mocks.open.mockResolvedValue(null)],
    ["the announcer can't be loaded", () => mocks.open.mockRejectedValue(new Error("offline"))],
    ["nothing answers in time", () => mocks.open.mockReturnValue(new Promise(() => undefined))],
  ])("leaves the whole game to the browser's voice if %s", async (_, prepare) => {
    prepare();
    const { change } = setUp();
    expect(browserSpeaks()).toBe(false);
    await act(async () => void (await vi.advanceTimersByTimeAsync(6100)));
    expect(browserSpeaks()).toBe(true);
    expect(mocks.talking).toHaveBeenLastCalledWith(false);
    // Recordings that turn up later wait for the next game, also after a visit to 3D.
    mocks.open.mockResolvedValue(booth);
    change({ active: false });
    change({ active: true });
    await settle();
    expect(booth.open).not.toHaveBeenCalled();
    expect(browserSpeaks()).toBe(true);
    change({ state: gameOf("two") });
    await settle();
    expect(booth.open).toHaveBeenCalledTimes(1);
    expect(browserSpeaks()).toBe(false);
  });

  it("falls silent rather than hand a game it has begun to the browser's voice", async () => {
    const { change } = setUp();
    await settle();
    change({ active: false });
    mocks.open.mockResolvedValue(null);
    change({ active: true });
    await settle();
    expect(browserSpeaks()).toBe(false);
    expect(mocks.talking).toHaveBeenLastCalledWith(false);
    change({ state: gameOf("two") });
    await settle();
    expect(browserSpeaks()).toBe(true);
  });

  it("begins again with a new session of the same game", async () => {
    const { change } = setUp();
    await settle();
    mocks.events = [event(4), event(5, "session")];
    change({});
    expect(booth.open).toHaveBeenLastCalledWith(event(5, "session"), "full");
    expect(booth.call).not.toHaveBeenCalled();
  });

  it("drops an announcer who arrives after the game was left", async () => {
    const { unmount } = setUp();
    unmount();
    await settle();
    expect(booth.dispose).toHaveBeenCalled();
    expect(booth.open).not.toHaveBeenCalled();
  });
});
