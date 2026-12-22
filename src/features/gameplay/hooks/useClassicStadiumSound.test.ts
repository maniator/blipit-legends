import { usePlayEvents } from "@feat/gameplay/context/index";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeState } from "@test/helpers/gameplay";

import { useClassicStadiumSound } from "./useClassicStadiumSound";

const { made, createClassicSound } = vi.hoisted(() => {
  const made = {
    unlock: vi.fn(),
    setVolumes: vi.fn(),
    setPaused: vi.fn(),
    setTalking: vi.fn(),
    setScene: vi.fn(),
    play: vi.fn(),
    hush: vi.fn(),
    dispose: vi.fn(),
  };
  return { made, createClassicSound: vi.fn(() => made) };
});
vi.mock("@feat/broadcast/audio/classic/classicSound", () => ({ createClassicSound }));
vi.mock("@feat/gameplay/context/index", async (load) => ({
  ...(await load<object>()),
  usePlayEvents: vi.fn(),
}));

const eventOf = (seq: number) => ({ seq, kind: "pitch" }) as PlayEvent;
const state = makeState({ teams: ["Harbor Kites", "Mesa Foxes"], gameInstanceId: "g1" });
const base = {
  active: true,
  state,
  paused: false,
  speed: 700,
  managedTeam: null,
  crowdVolume: 0,
  organVolume: 1,
  deciding: false,
};
const arrive = () => act(async () => void (await vi.dynamicImportSettled()));

describe("useClassicStadiumSound", () => {
  let events: PlayEvent[];
  beforeEach(() => {
    vi.clearAllMocks();
    events = [];
    vi.mocked(usePlayEvents).mockImplementation(() => events);
  });
  afterEach(() => vi.useRealTimers());

  const listen = async (options: Partial<Parameters<typeof useClassicStadiumSound>[0]> = {}) => {
    const hook = renderHook((props) => useClassicStadiumSound(props), {
      initialProps: { ...base, ...options } as Parameters<typeof useClassicStadiumSound>[0],
    });
    await arrive();
    return hook;
  };

  it.each([
    ["with both volumes at zero", { organVolume: 0 }],
    ["while 3D is showing", { active: false }],
  ])("loads nothing %s", async (_, options) => {
    const { result } = await listen(options);
    expect(createClassicSound).not.toHaveBeenCalled();
    expect(result.current).toBe(false);
  });

  it("plays at the home park, and steps in for the older tunes", async () => {
    const { result } = await listen({ crowdVolume: 0.4 });
    expect(createClassicSound).toHaveBeenCalledWith({ identity: "Mesa Foxes", game: "Harbor Kites|g1" }); // prettier-ignore
    expect(made.setVolumes).toHaveBeenCalledWith({ crowd: 0.4, music: 1 });
    expect(made.unlock).toHaveBeenCalled();
    expect(result.current).toBe(true);
  });

  it("leaves the stretch and the fanfare to the older tunes at Instant", async () => {
    const { result } = await listen({ speed: 0 });
    expect(result.current).toBe(false);
  });

  it("answers each new play once, and none from before anybody listened", async () => {
    events = [eventOf(1), eventOf(2), eventOf(3)];
    const { rerender } = await listen();
    expect(made.play).not.toHaveBeenCalled();
    events = [...events, eventOf(4)];
    rerender(base);
    rerender({ ...base, paused: true });
    expect(made.play).toHaveBeenCalledTimes(1);
    expect(made.play).toHaveBeenCalledWith(events[3], { speed: 700, managedTeam: null });
    expect(made.setPaused).toHaveBeenLastCalledWith(true);
  });

  it("stops the organist for a decision, and everything when 3D takes over", async () => {
    const { rerender, result } = await listen();
    rerender({ ...base, deciding: true });
    expect(made.hush).toHaveBeenCalledTimes(1);
    rerender({ ...base, active: false });
    expect(made.dispose).toHaveBeenCalledTimes(1);
    expect(result.current).toBe(false);
  });

  it("lets the stands empty a while after the last out", async () => {
    const { rerender } = await listen();
    vi.useFakeTimers();
    rerender({ ...base, state: { ...state, gameOver: true } });
    act(() => void vi.advanceTimersByTime(20_000));
    expect(made.dispose).not.toHaveBeenCalled();
    act(() => void vi.advanceTimersByTime(6_000));
    expect(made.dispose).toHaveBeenCalledTimes(1);
  });
});
