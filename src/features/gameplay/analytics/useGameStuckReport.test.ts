import { sendEvent } from "@shared/utils/analytics";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { STUCK_AFTER_MS, useGameStuckReport } from "./useGameStuckReport";

vi.mock("@shared/utils/analytics", () => ({ sendEvent: vi.fn() }));

const pass = (ms: number) => act(() => vi.advanceTimersByTime(ms));
const watch = () =>
  renderHook(({ playing, pitch }) => useGameStuckReport(playing, pitch), {
    initialProps: { playing: true, pitch: 1 },
  });

beforeEach(() => {
  vi.useFakeTimers();
  vi.mocked(sendEvent).mockClear();
});
afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

it("reports a game without a new pitch for a minute, once per place", () => {
  const { rerender } = watch();
  pass(STUCK_AFTER_MS - 1);
  expect(sendEvent).not.toHaveBeenCalled();
  pass(1);
  expect(vi.mocked(sendEvent).mock.calls).toEqual([["game_stuck"]]);
  rerender({ playing: false, pitch: 1 });
  rerender({ playing: true, pitch: 1 });
  pass(STUCK_AFTER_MS * 3);
  expect(sendEvent).toHaveBeenCalledTimes(1);
  rerender({ playing: true, pitch: 2 });
  pass(STUCK_AFTER_MS);
  expect(sendEvent).toHaveBeenCalledTimes(2);
});

it("says nothing while pitches come, or while the game waits for somebody", () => {
  const { rerender } = watch();
  for (let pitch = 2; pitch < 10; pitch++) {
    pass(STUCK_AFTER_MS / 2);
    rerender({ playing: true, pitch });
  }
  rerender({ playing: false, pitch: 10 });
  pass(STUCK_AFTER_MS * 2);
  expect(sendEvent).not.toHaveBeenCalled();
});

it("starts over when the computer slept", () => {
  watch();
  pass(STUCK_AFTER_MS - 5_000);
  vi.setSystemTime(Date.now() + 3_600_000);
  const awake = performance.now();
  vi.spyOn(performance, "now").mockImplementation(() => awake + 3_600_000);
  pass(5_000);
  expect(sendEvent).not.toHaveBeenCalled();
});

it("says nothing about a game that nobody can see", () => {
  vi.spyOn(document, "hidden", "get").mockReturnValue(true);
  watch();
  pass(STUCK_AFTER_MS * 2);
  expect(sendEvent).not.toHaveBeenCalled();
});
