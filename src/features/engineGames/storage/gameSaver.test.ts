import { advance, createGame, keepUp, type Running, startRunning } from "@blipit/engine";
import { testSetup } from "@blipit/engine/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createGameSaver, SAVE_EVERY_MS } from "./gameSaver";

const halfInnings = (count: number): Running[] => {
  const states: Running[] = [];
  let running = startRunning(createGame(testSetup(1)));
  while (states.length < count) {
    running = keepUp(running, advance(running.game, { until: "half" }));
    states.push(running);
  }
  return states;
};

const [one, two, three] = halfInnings(3);

const keep = vi.fn<(running: Running) => Promise<boolean>>();
const onProblem = vi.fn();
const stored = () => keep.mock.calls.map(([{ book, closed }]) => [book.next, closed.length]);

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  keep.mockReset().mockResolvedValue(true);
  onProblem.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("createGameSaver", () => {
  it("stores the first state at once, then the latest one a second later", async () => {
    const saver = createGameSaver({ store: { keep }, onProblem });
    saver.keep(one);
    await vi.advanceTimersByTimeAsync(0);
    expect(stored()).toEqual([[one.book.next, 1]]);

    saver.keep(two);
    saver.keep(three);
    await vi.advanceTimersByTimeAsync(SAVE_EVERY_MS - 1);
    expect(keep).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    // Both half innings that ended meanwhile come along.
    expect(stored()[1]).toEqual([three.book.next, 2]);
    await vi.advanceTimersByTimeAsync(SAVE_EVERY_MS * 3);
    expect(keep).toHaveBeenCalledTimes(2);
  });

  it("stores right away on flush, after the write that is under way", async () => {
    let finish = () => {};
    keep.mockReturnValueOnce(new Promise((resolve) => (finish = () => resolve(true))));
    const saver = createGameSaver({ store: { keep }, onProblem });
    saver.keep(one);
    await vi.advanceTimersByTimeAsync(0);
    saver.keep(two);
    const flushed = saver.flush();
    await vi.advanceTimersByTimeAsync(0);
    expect(keep).toHaveBeenCalledTimes(1);

    finish();
    await flushed;
    expect(stored()[1]).toEqual([two.book.next, 1]);
    await saver.flush();
    expect(keep).toHaveBeenCalledTimes(2);
  });

  it("goes on when the device is full, says so once, and loses no half inning", async () => {
    keep.mockRejectedValueOnce(new Error("full")).mockRejectedValueOnce(new Error("full"));
    const saver = createGameSaver({ store: { keep }, onProblem });
    saver.keep(one);
    await saver.flush();
    saver.keep(two);
    await saver.flush();
    expect(onProblem).toHaveBeenCalledTimes(1);

    saver.keep(three);
    await saver.flush();
    expect(stored()[2]).toEqual([three.book.next, 3]);
    expect(keep.mock.calls[2][0].closed.map(({ inning, batting }) => [inning, batting])).toEqual([
      [1, 0],
      [1, 1],
      [2, 0],
    ]);

    keep.mockRejectedValueOnce(new Error("full"));
    saver.keep(three);
    await saver.flush();
    expect(onProblem).toHaveBeenCalledTimes(2);
  });

  it("stores the same state again on the next call when a write failed", async () => {
    keep.mockRejectedValueOnce(new Error("busy"));
    const saver = createGameSaver({ store: { keep }, onProblem });
    saver.keep(one);
    await vi.advanceTimersByTimeAsync(0);
    await saver.flush();
    expect(stored()).toEqual([
      [one.book.next, 1],
      [one.book.next, 1],
    ]);
  });
});
