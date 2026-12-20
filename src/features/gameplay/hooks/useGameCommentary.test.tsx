import * as React from "react";

import { installNeuralRenderer } from "@feat/gameplay/broadcast/commentary/neural";
import * as commentary from "@feat/gameplay/broadcast/commentary/plan";
import * as studio from "@feat/gameplay/broadcast/commentary/voiceBank";
import { GameProviderWrapper, useGameContext } from "@feat/gameplay/context/index";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { isSpeechPending } from "@feat/gameplay/utils/announce";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { useGameCommentary } from "./useGameCommentary";

const settings = {
  speed: 700,
  paused: false,
  volume: 1,
  gameStarted: true,
  awayTeamDoc: null,
  homeTeamDoc: null,
};
const wrapper = ({ children }: { children: React.ReactNode }) => (
  <React.StrictMode>
    <GameProviderWrapper typedCommentary>{children}</GameProviderWrapper>
  </React.StrictMode>
);
const speak = vi.mocked(window.speechSynthesis.speak);
const setup = () =>
  renderHook(
    (props) => {
      useGameCommentary(props);
      return useGameContext();
    },
    { wrapper, initialProps: settings },
  );

beforeEach(() => {
  vi.clearAllMocks();
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

it("preserves the accessible play log and speaks each committed result exactly once", () => {
  const { result, rerender, unmount } = setup();
  act(() =>
    result.current.dispatch({ type: "strike", payload: { swung: false, pitchType: "fastball" } }),
  );
  expect(result.current.log.length).toBeGreaterThan(0);
  const log = [...result.current.log];
  expect(speak).not.toHaveBeenCalled();
  rerender({ ...settings, volume: 0.5 });
  vi.advanceTimersByTime(629);
  expect(speak).not.toHaveBeenCalled();
  vi.advanceTimersByTime(1);
  expect(speak).toHaveBeenCalledOnce();
  expect(speak.mock.calls[0][0].text).toMatch(/strike/i);
  expect(speak.mock.calls[0][0].volume).toBe(0.5);
  expect(result.current.log).toEqual(log);
  unmount();
  expect(isSpeechPending()).toBe(false);
});

it("cancels the last call on pause but speaks a fresh explicit pitch or manager move exactly once", () => {
  const { result, rerender } = setup();
  act(() => result.current.dispatch({ type: "strike" }));
  expect(isSpeechPending()).toBe(true);
  rerender({ ...settings, paused: true });
  expect(isSpeechPending()).toBe(false);
  act(() => result.current.dispatch({ type: "strike" }));
  vi.advanceTimersByTime(630);
  expect(speak).toHaveBeenCalledOnce();
  act(() => result.current.dispatch({ type: "set_defensive_shift", payload: true }));
  vi.advanceTimersByTime(500);
  expect(speak).toHaveBeenCalledTimes(2);
  expect(speak.mock.calls[1][0].text).toMatch(/shift/i);
  rerender(settings);
  vi.runAllTimers();
  expect(speak).toHaveBeenCalledTimes(2);
});

it.each([{ speed: 0 }, { volume: 0 }, { gameStarted: false }])(
  "cancels and discards calls while disabled by %j",
  (flags) => {
    const { result, rerender } = setup();
    act(() => result.current.dispatch({ type: "strike" }));
    expect(isSpeechPending()).toBe(true);
    rerender({ ...settings, ...flags });
    expect(isSpeechPending()).toBe(false);
    act(() => result.current.dispatch({ type: "strike" }));
    rerender(settings);
    vi.runAllTimers();
    expect(speak).not.toHaveBeenCalled();
  },
);

it("drops in-flight speech when a save is restored, even for the same game", () => {
  const { result } = setup();
  const original = createFreshGameState(["A", "B"]);
  act(() => result.current.dispatch({ type: "restore_game", payload: original }));
  act(() => result.current.dispatch({ type: "strike" }));
  vi.advanceTimersByTime(630);
  expect(speak).toHaveBeenCalledOnce();
  act(() =>
    result.current.dispatch({ type: "restore_game", payload: { ...original, gameOver: true } }),
  );
  expect(isSpeechPending()).toBe(false);
  expect(window.speechSynthesis.cancel).toHaveBeenCalled();
  vi.runAllTimers();
  expect(speak).toHaveBeenCalledOnce();
});

it("drops commentary in hidden tabs and never replays it on return", () => {
  const { result } = setup();
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  act(() => result.current.dispatch({ type: "strike" }));
  hidden.mockReturnValue(true);
  document.dispatchEvent(new Event("visibilitychange"));
  act(() => result.current.dispatch({ type: "strike" }));
  hidden.mockReturnValue(false);
  hidden.mockRestore();
  document.dispatchEvent(new Event("visibilitychange"));
  vi.runAllTimers();
  expect(speak).not.toHaveBeenCalled();
});

it("drops a delayed play immediately on a speed change without replay on the new clock", () => {
  const { result, rerender } = setup();
  rerender({ ...settings, speed: 6500 });
  act(() => result.current.dispatch({ type: "strike" }));
  expect(isSpeechPending()).toBe(true);
  rerender({ ...settings, speed: 2200 });
  expect(isSpeechPending()).toBe(false);
  vi.runAllTimers();
  expect(speak).not.toHaveBeenCalled();
});

it("shares only this game's conversation, and forgets it on same-game restores", () => {
  const plan = vi.spyOn(commentary, "buildCommentary");
  const { result } = setup();
  const dispatch = result.current.dispatch;
  const game = createFreshGameState(["A", "B"]);
  function pitch() {
    act(() => dispatch({ type: "strike" }));
    return plan.mock.calls.at(-1)?.[1].conversation;
  }
  try {
    act(() => dispatch({ type: "restore_game", payload: game }));
    const opening = pitch();
    expect(opening).toBeDefined();
    expect(pitch()).toBe(opening);
    act(() => dispatch({ type: "restore_game", payload: game }));
    expect(pitch()).not.toBe(opening);
    expect(result.current).not.toHaveProperty("conversation");
  } finally {
    plan.mockRestore();
  }
});

it("keeps the chosen device lead on radio before the voice list arrives", () => {
  const plan = vi.spyOn(commentary, "buildCommentary");
  const mixer = vi.spyOn(studio, "openBooth").mockReturnValue(() => {});
  const preferences = {
    commentaryStyle: "radio",
    recordedCommentary: true,
    "commentaryVoice:lead": "device",
    "commentaryLevel:analyst": 0,
  };
  try {
    for (const [key, value] of Object.entries(preferences))
      localStorage.setItem(key, JSON.stringify(value));
    const { result, unmount } = setup();
    act(() => result.current.dispatch({ type: "strike" }));
    expect(plan.mock.calls.at(-1)?.[1]).toMatchObject({
      style: "radio",
      leadMuted: false,
      noDeviceVoices: false,
    });
    unmount();
  } finally {
    for (const key of Object.keys(preferences)) localStorage.removeItem(key);
    mixer.mockRestore();
    plan.mockRestore();
  }
});

it("keeps the Radio fallback when a local renderer is ready but no native voice is listed", () => {
  const plan = vi.spyOn(commentary, "buildCommentary");
  const mixer = vi.spyOn(studio, "openBooth").mockReturnValue(() => {});
  const remove = installNeuralRenderer(async () => ({
    sampleRate: 24000,
    samples: new Float32Array(7200).fill(0.1),
  }));
  localStorage.setItem("commentaryStyle", JSON.stringify("radio"));
  localStorage.setItem("recordedCommentary", "true");
  try {
    const { result, unmount } = setup();
    act(() => result.current.dispatch({ type: "strike" }));
    expect(plan.mock.calls.at(-1)?.[1]).toMatchObject({
      style: "radio",
      recorded: true,
      noDeviceVoices: true,
    });
    unmount();
  } finally {
    localStorage.removeItem("commentaryStyle");
    localStorage.removeItem("recordedCommentary");
    mixer.mockRestore();
    remove();
    plan.mockRestore();
  }
});
