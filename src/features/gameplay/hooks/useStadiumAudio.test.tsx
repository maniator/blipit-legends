import * as React from "react";

import { createBroadcastAudio } from "@feat/gameplay/broadcast/audio";
import type { MusicCue } from "@feat/gameplay/broadcast/audio/musicCue";
import { BroadcastPacer } from "@feat/gameplay/broadcast/model/pacing";
import type { ViewMode } from "@feat/gameplay/broadcast/ui/preferences";
import { GameProviderWrapper, useGameContext } from "@feat/gameplay/context/index";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { isSpeechPending } from "@feat/gameplay/utils/announce";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useStadiumAudio } from "./useStadiumAudio";

vi.mock("@feat/gameplay/broadcast/audio", () => ({ createBroadcastAudio: vi.fn() }));

const mixer = {
  music: vi.fn((cue?: MusicCue) => (cue ? 1.6 : 0)),
  cue: vi.fn(),
  setVolumes: vi.fn(),
  clearCues: vi.fn(),
  dispose: vi.fn(),
  setPaused: vi.fn(),
};
const props: Parameters<typeof useStadiumAudio>[0] = {
  volumes: { crowd: 0.7, effects: 0.3, ambience: 0.1 },
  playback: { speed: 700, paused: false },
  mode: "classic" as ViewMode,
};

const mount = () =>
  renderHook(
    (settings) => {
      const audio = useStadiumAudio(settings);
      return { audio, dispatch: useGameContext().dispatch };
    },
    {
      initialProps: props,
      wrapper: ({ children }) => (
        <GameProviderWrapper typedCommentary>{children}</GameProviderWrapper>
      ),
    },
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
  vi.mocked(createBroadcastAudio).mockReturnValue(mixer);
});
afterEach(() => {
  vi.useRealTimers();
});

function classic() {
  const pacer = new BroadcastPacer();
  const settings = {
    ...props,
    volumes: { ...props.volumes, music: 0.6 },
    gameStarted: true,
    pacer,
  };
  const mounted = mount();
  mounted.rerender(settings);
  const dispatch = mounted.result.current.dispatch;
  const restore = (changes = {}) =>
    act(() =>
      dispatch({
        type: "restore_game",
        payload: { ...createFreshGameState(["Visitors", "Comets"]), ...changes },
      }),
    );
  const strike = () => act(() => dispatch({ type: "strike" }));
  return { ...mounted, pacer, settings, restore, strike };
}

it("opens once per live Classic game and releases the timer when muted or hidden", () => {
  const { pacer, settings, rerender, unmount, restore } = classic();
  restore();
  vi.advanceTimersByTime(120);
  expect(mixer.music).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({
      song: "opening",
      park: "Comets",
      elapsed: 0,
    }),
  );
  expect(pacer.hasStadiumMusic()).toBe(true);
  expect(pacer.classicMusicRemaining()).toBeGreaterThan(0);
  rerender({ ...settings, volumes: { ...settings.volumes, music: 0 } });
  expect(pacer.classicMusicRemaining()).toBe(0);
  rerender(settings);
  vi.advanceTimersByTime(1000);
  expect(mixer.music.mock.calls.filter(([cue]) => cue)).toHaveLength(1);
  restore();
  vi.advanceTimersByTime(120);
  expect(pacer.classicMusicRemaining()).toBeGreaterThan(0);
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  document.dispatchEvent(new Event("visibilitychange"));
  hidden.mockRestore();
  expect(pacer.classicMusicRemaining()).toBe(0);
  unmount();
  expect(pacer.hasStadiumMusic()).toBe(false);
});

it("checks queued speech at Classic inning breaks without extending the phrase", () => {
  const { pacer, restore, strike } = classic();
  restore({ inning: 3, strikes: 2, outs: 2 });
  strike();
  vi.advanceTimersByTime(675);
  expect(mixer.music).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ song: "break", speechPending: isSpeechPending }),
  );
  expect(pacer.classicMusicRemaining()).toBeGreaterThan(0);
  vi.advanceTimersByTime(1660);
  expect(pacer.classicMusicRemaining()).toBe(0);
});

it("starts the stretch after Classic contact and keeps the music clock through fader changes", () => {
  const { pacer, settings, rerender, restore, strike } = classic();
  restore({ inning: 7, strikes: 2, outs: 2 });
  strike();
  vi.advanceTimersByTime(629);
  expect(mixer.music).not.toHaveBeenCalled();
  vi.advanceTimersByTime(45);
  expect(mixer.music).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ song: "stretch", park: "Comets" }),
  );
  rerender({ ...settings, volumes: { ...settings.volumes, music: 0.25 } });
  expect(pacer.classicMusicRemaining()).toBeGreaterThan(0);
  vi.advanceTimersByTime(1700);
  expect(pacer.classicMusicRemaining()).toBe(0);
  expect(mixer.music).toHaveBeenCalledOnce();
});

it("never waits on an ordinary pitch, a silent browser, a manual pitch or a restored game", () => {
  const { pacer, settings, restore, rerender, strike } = classic();
  restore({ inning: 3 });
  strike();
  vi.advanceTimersByTime(800);
  expect(mixer.music).not.toHaveBeenCalled();
  expect(pacer.classicMusicRemaining()).toBe(0);
  mixer.music.mockReturnValueOnce(0);
  restore({ inning: 3, strikes: 2 });
  strike();
  vi.advanceTimersByTime(800);
  expect(mixer.music).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ song: "strikeout" }),
  );
  expect(pacer.classicMusicRemaining()).toBe(0);
  rerender({ ...settings, playback: { ...props.playback, paused: true } });
  restore({ inning: 3, strikes: 2 });
  strike();
  vi.advanceTimersByTime(800);
  expect(pacer.classicMusicRemaining()).toBe(0);
  restore({ inning: 7, atBat: 1, gameOver: true });
  rerender(settings);
  vi.advanceTimersByTime(800);
  expect(
    mixer.music.mock.calls.some(([cue]) => cue?.song === "victory" || cue?.song === "closing"),
  ).toBe(false);
});

it("plays a home win only for a newly settled game and never reserves extra play time", () => {
  const { pacer, restore, strike } = classic();
  restore({ inning: 9, score: [1, 3], inningRuns: [[1], [3]], strikes: 2, outs: 2 });
  strike();
  vi.advanceTimersByTime(800);
  expect(mixer.music).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ song: "victory" }));
  expect(mixer.setPaused).toHaveBeenLastCalledWith(true, { finishCues: true });
  expect(pacer.classicMusicRemaining()).toBe(0);
});

it("saves the extended Classic cheer for a newly scored winning run", () => {
  const { result, restore } = classic();
  const tied = { inning: 9, atBat: 1, score: [2, 2], baseLayout: [1, 1, 1] };
  restore(tied);
  act(() => result.current.dispatch({ type: "intentional_walk" }));
  vi.advanceTimersByTime(664);
  expect(mixer.cue).not.toHaveBeenCalledWith("cheer", expect.anything());
  vi.advanceTimersByTime(101);
  expect(mixer.cue).toHaveBeenCalledWith("cheer", { celebration: "walk-off" });
  mixer.cue.mockClear();
  restore({ ...tied, score: [2, 3], gameOver: true });
  vi.advanceTimersByTime(900);
  expect(mixer.cue).not.toHaveBeenCalled();
});

it("keeps one mixer across modes and leaves 3D timing to the renderer", () => {
  const { result, rerender, unmount } = mount();
  expect(result.current.audio.current).toBe(mixer);
  expect(mixer.setVolumes).toHaveBeenCalledWith(props.volumes);
  const pitch = () => act(() => result.current.dispatch({ type: "strike" }));
  pitch();
  rerender({ ...props, volumes: { ...props.volumes, effects: 0.8 } });
  vi.advanceTimersByTime(629);
  expect(mixer.cue).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(mixer.cue).toHaveBeenCalledExactlyOnceWith("glove");
  pitch();
  rerender({ ...props, mode: "broadcast" });
  pitch();
  rerender(props);
  vi.advanceTimersByTime(2000);
  expect(mixer.cue).toHaveBeenCalledTimes(1);
  expect(createBroadcastAudio).toHaveBeenCalledOnce();
  expect(mixer.dispose).not.toHaveBeenCalled();
  unmount();
  expect(mixer.dispose).toHaveBeenCalledOnce();
});

it("drops cues on pause, hide, restore and Instant but allows a fresh manual pitch", () => {
  const { result, rerender } = mount();
  const pitch = () => act(() => result.current.dispatch({ type: "strike" }));
  pitch();
  rerender({ ...props, playback: { ...props.playback, paused: true } });
  vi.advanceTimersByTime(2000);
  expect(mixer.cue).not.toHaveBeenCalled();
  pitch();
  vi.advanceTimersByTime(2500);
  expect(mixer.cue).toHaveBeenCalledExactlyOnceWith("glove");
  expect(mixer.setPaused).toHaveBeenLastCalledWith(true, { finishCues: true });
  rerender(props);
  pitch();
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  document.dispatchEvent(new Event("visibilitychange"));
  hidden.mockRestore();
  vi.advanceTimersByTime(2000);
  pitch();
  act(() =>
    result.current.dispatch({ type: "restore_game", payload: createFreshGameState(["A", "B"]) }),
  );
  vi.advanceTimersByTime(2000);
  rerender({ ...props, playback: { speed: 0, paused: false } });
  pitch();
  rerender(props);
  vi.advanceTimersByTime(2000);
  expect(mixer.cue).toHaveBeenCalledTimes(1);
});

it("doesn't invent a pitch for manager changes or an intentional walk", () => {
  const { result } = mount();
  act(() => result.current.dispatch({ type: "set_defensive_shift", payload: true }));
  vi.advanceTimersByTime(2000);
  act(() => result.current.dispatch({ type: "intentional_walk" }));
  vi.advanceTimersByTime(2000);
  expect(mixer.cue).not.toHaveBeenCalled();
});

it("opens the park on the first Slow pitch and cancels the pending call on mode change", () => {
  const { result, rerender } = mount();
  rerender({ ...props, playback: { speed: 1200, paused: false } });
  act(() => result.current.dispatch({ type: "strike" }));
  expect(mixer.cue).toHaveBeenCalledExactlyOnceWith("park");
  vi.advanceTimersByTime(650);
  expect(mixer.cue).toHaveBeenLastCalledWith("glove");
  rerender({ ...props, mode: "broadcast" });
  vi.advanceTimersByTime(1200);
  expect(mixer.cue).toHaveBeenCalledTimes(2);
});

it.each(["classic", "broadcast"] as const)(
  "keeps finished %s saves silent after unmute and restores play on a new game",
  (mode) => {
    const { result, rerender } = mount();
    rerender({ ...props, mode });
    const state = createFreshGameState(["A", "B"]);
    act(() =>
      result.current.dispatch({ type: "restore_game", payload: { ...state, gameOver: true } }),
    );
    expect(mixer.setPaused).toHaveBeenLastCalledWith(true);
    rerender({ ...props, mode, volumes: { ambience: 0, effects: 0, crowd: 0 } });
    rerender({ ...props, mode });
    expect(mixer.setPaused).toHaveBeenLastCalledWith(true);
    vi.advanceTimersByTime(12000);
    expect(mixer.cue).not.toHaveBeenCalled();
    act(() => result.current.dispatch({ type: "restore_game", payload: state }));
    expect(mixer.setPaused).toHaveBeenLastCalledWith(false);
  },
);

it("lets the fresh final reaction finish before suspending the Classic mixer", () => {
  const { result, rerender } = mount();
  const state = createFreshGameState(["A", "B"]);
  act(() =>
    result.current.dispatch({
      type: "restore_game",
      payload: {
        ...state,
        inning: 9,
        atBat: 1,
        score: [1, 0],
        inningRuns: [[1], []],
        strikes: 2,
        outs: 2,
      },
    }),
  );
  act(() => result.current.dispatch({ type: "strike" }));
  vi.advanceTimersByTime(699);
  expect(mixer.setPaused).toHaveBeenLastCalledWith(false);
  expect(mixer.cue).toHaveBeenCalledWith("glove");
  vi.advanceTimersByTime(101);
  expect(mixer.setPaused).toHaveBeenLastCalledWith(true, { finishCues: true });
  rerender({ ...props, mode: "broadcast" });
  expect(mixer.setPaused).toHaveBeenLastCalledWith(true);
});

it("preserves an in-flight manual 3D pitch while unmuting", () => {
  const { rerender } = mount();
  const paused = { ...props, mode: "broadcast" as const, playback: { speed: 6500, paused: true } };
  rerender({ ...paused, volumes: { crowd: 0, ambience: 0, effects: 0 } });
  mixer.setPaused(false); // Canvas starts a manual play.
  rerender(paused);
  expect(mixer.setPaused).toHaveBeenLastCalledWith(false);
});
