import { advance, createGame, keepUp, type Running, startRunning } from "@blipit/engine";
import { testSetup } from "@blipit/engine/testing";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import type { KeepResult } from "./engineGameStore";
import {
  createGameSaver,
  MAX_WAIT_MS,
  RETRY_MS,
  SAVE_EVERY_MS,
  TRIES_ONCE_LEFT,
} from "./gameSaver";

const halfInnings = (count: number): Running[] => {
  const states: Running[] = [];
  let running = startRunning(createGame(testSetup(1)));
  while (states.length < count) {
    running = keepUp(running, advance(running.game, { until: "half" }));
    states.push(running);
  }
  return states;
};

const [one, two, three, four] = halfInnings(4);

const keep = vi.fn<(running: Running) => Promise<KeepResult>>();
const create = vi.fn<() => Promise<boolean>>();
const store = { create, keep };
const KEPT: KeepResult = { stored: true, unstored: [] };
const onProblem = vi.fn();
const stored = () => keep.mock.calls.map(([{ book, closed }]) => [book.next, closed.length]);

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "warn").mockImplementation(() => {});
  keep.mockReset().mockResolvedValue(KEPT);
  create.mockReset().mockResolvedValue(true);
  onProblem.mockReset();
});

afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe("createGameSaver", () => {
  it("stores the first state at once, then the latest one a second later", async () => {
    const saver = createGameSaver({ store, onProblem });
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
    keep.mockReturnValueOnce(new Promise((resolve) => (finish = () => resolve(KEPT))));
    const saver = createGameSaver({ store, onProblem });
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
    const saver = createGameSaver({ store, onProblem });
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
    saver.keep(four);
    await saver.flush();
    expect(onProblem).toHaveBeenCalledTimes(2);
  });

  it("tries again by itself after a failed write, and never goes back to an older state", async () => {
    keep.mockRejectedValueOnce(new Error("busy"));
    const saver = createGameSaver({ store, onProblem });
    saver.keep(one);
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    expect(stored()).toEqual([
      [one.book.next, 1],
      [one.book.next, 1],
    ]);

    keep.mockImplementationOnce(async () => {
      saver.keep(three);
      throw new Error("busy");
    });
    saver.keep(two);
    await vi.advanceTimersByTimeAsync(RETRY_MS * 2);
    expect(stored().slice(2)).toEqual([
      [two.book.next, 1],
      [three.book.next, 2],
    ]);
  });

  it("hands in half innings again that could not be stored", async () => {
    keep.mockResolvedValueOnce({ stored: true, unstored: one.closed });
    const saver = createGameSaver({ store, onProblem });
    saver.keep(one);
    expect(await saver.flush()).toBe(true);
    saver.keep(two);
    await saver.flush();
    expect(stored()[1]).toEqual([two.book.next, 2]);
    expect(onProblem).not.toHaveBeenCalled();
  });

  it("hands them in by itself when nothing else happens, without calling it a problem", async () => {
    keep.mockResolvedValueOnce({ stored: true, unstored: one.closed });
    keep.mockRejectedValueOnce(new Error("busy"));
    keep.mockResolvedValueOnce({ stored: false, why: "over" });
    const saver = createGameSaver({ store, onProblem });
    saver.keep(one);
    await vi.advanceTimersByTimeAsync(RETRY_MS * 4);
    expect(stored()).toEqual(Array(3).fill([one.book.next, 1]));
    expect(onProblem).not.toHaveBeenCalled();
  });

  it("stores a new state within a second, also while waiting to try again", async () => {
    keep.mockRejectedValueOnce(new Error("busy"));
    const saver = createGameSaver({ store, onProblem });
    saver.keep(one);
    await vi.advanceTimersByTimeAsync(0);
    saver.keep(two);
    await vi.advanceTimersByTimeAsync(SAVE_EVERY_MS);
    expect(stored()[1]).toEqual([two.book.next, 2]);
  });

  it("begins a new game, again if the first try fails", async () => {
    create.mockRejectedValueOnce(new Error("full"));
    const begin = { seasonGameId: "sg_1" };
    const saver = createGameSaver({ store, begin, onProblem });
    saver.keep(one);
    expect(await saver.flush()).toBe(false);
    expect(keep).not.toHaveBeenCalled();
    expect(onProblem).toHaveBeenCalledTimes(1);

    saver.keep(two);
    expect(await saver.flush()).toBe(true);
    saver.keep(three);
    await saver.flush();
    expect(create).toHaveBeenCalledTimes(2);
    expect(create).toHaveBeenLastCalledWith(expect.objectContaining(begin));
    expect(stored()).toEqual([
      [two.book.next, 2],
      [three.book.next, 1],
    ]);
  });

  it("never writes to a game that was there already", async () => {
    create.mockResolvedValue(false);
    const saver = createGameSaver({ store, begin: {}, onProblem });
    for (const state of [one, two]) {
      saver.keep(state);
      expect(await saver.flush()).toBe(false);
    }
    expect(keep).not.toHaveBeenCalled();
    expect(onProblem).toHaveBeenCalledTimes(1);
  });

  it("says so when the store refuses the game", async () => {
    keep.mockResolvedValue({ stored: false, why: "missing" });
    const saver = createGameSaver({ store, onProblem });
    saver.keep(one);
    expect(await saver.flush()).toBe(false);
    expect(onProblem).toHaveBeenCalledTimes(1);
  });

  it("goes on when onProblem fails", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    onProblem.mockImplementationOnce(() => {
      throw new Error("no screen");
    });
    keep.mockRejectedValueOnce(new Error("full"));
    const saver = createGameSaver({ store, onProblem });
    saver.keep(one);
    expect(await saver.flush()).toBe(false);
    expect(await saver.flush()).toBe(true);
  });

  it("doesn't hold up the game when the database never answers", async () => {
    keep.mockReturnValue(new Promise(() => {}));
    const saver = createGameSaver({ store, onProblem });
    saver.keep(one);
    const flushed = saver.flush();
    await vi.advanceTimersByTimeAsync(MAX_WAIT_MS);
    expect(await flushed).toBe(false);
    expect(onProblem).toHaveBeenCalledTimes(1);

    // It waits only once.
    saver.keep(two);
    expect(await saver.flush()).toBe(false);
    expect(onProblem).toHaveBeenCalledTimes(1);
  });

  it("goes on as before once the database answers after all", async () => {
    let answer = () => {};
    keep.mockReturnValueOnce(new Promise((resolve) => (answer = () => resolve(KEPT))));
    const saver = createGameSaver({ store, onProblem });
    saver.keep(one);
    const flushed = saver.flush();
    await vi.advanceTimersByTimeAsync(MAX_WAIT_MS);
    await flushed;
    saver.keep(two);
    answer();
    await vi.advanceTimersByTimeAsync(SAVE_EVERY_MS);
    saver.keep(three);
    expect(await saver.flush()).toBe(true);
    expect(stored().at(-1)).toEqual([three.book.next, 1]);
  });

  it("doesn't call a write that ended in time a problem afterwards", async () => {
    const saver = createGameSaver({ store, onProblem });
    saver.keep(one);
    await saver.flush();
    await vi.advanceTimersByTimeAsync(MAX_WAIT_MS * 3);
    expect(onProblem).not.toHaveBeenCalled();
  });

  it("gives the write its time again after the page was frozen", async () => {
    let answer = () => {};
    keep.mockReturnValueOnce(new Promise((resolve) => (answer = () => resolve(KEPT))));
    const saver = createGameSaver({ store, onProblem });
    saver.keep(one);
    const flushed = saver.flush();
    vi.setSystemTime(Date.now() + 3_600_000);
    await vi.advanceTimersByTimeAsync(MAX_WAIT_MS);
    answer();
    expect(await flushed).toBe(true);
    expect(onProblem).not.toHaveBeenCalled();
  });

  it("goes on storing when the clock is set back", async () => {
    const saver = createGameSaver({ store, onProblem });
    saver.keep(one);
    await saver.flush();
    vi.setSystemTime(Date.now() - 3_600_000);
    saver.keep(two);
    await vi.advanceTimersByTimeAsync(SAVE_EVERY_MS);
    expect(keep).toHaveBeenCalledTimes(2);
  });

  it("stores what is left when it stops, and nothing after that", async () => {
    const saver = createGameSaver({ store, onProblem });
    saver.keep(one);
    await saver.flush();
    saver.keep(two);
    await saver.stop();
    saver.keep(three);
    await vi.advanceTimersByTimeAsync(SAVE_EVERY_MS * 5);
    expect(stored()).toEqual([
      [one.book.next, 1],
      [two.book.next, 1],
    ]);
  });

  it("stores a game that was left on a full device once there is room", async () => {
    keep.mockRejectedValue(new Error("disk full"));
    const saver = createGameSaver({ store, onProblem });
    saver.keep(one);
    expect(await saver.stop()).toBe(false);
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    keep.mockClear().mockResolvedValue(KEPT);
    await vi.advanceTimersByTimeAsync(RETRY_MS);
    expect(stored()).toEqual([[one.book.next, 1]]);
    await vi.advanceTimersByTimeAsync(RETRY_MS * 3);
    expect(keep).toHaveBeenCalledTimes(1);
  });

  it("gives up on a game that was left after a minute, or when it is dropped", async () => {
    keep.mockRejectedValue(new Error("disk full"));
    const left = createGameSaver({ store, onProblem });
    left.keep(one);
    await left.stop();
    await vi.advanceTimersByTimeAsync(RETRY_MS * TRIES_ONCE_LEFT);
    keep.mockClear();
    await vi.advanceTimersByTimeAsync(RETRY_MS * 3);
    expect(keep).not.toHaveBeenCalled();

    const dropped = createGameSaver({ store, onProblem });
    dropped.keep(one);
    await dropped.stop();
    await dropped.drop();
    keep.mockClear();
    await vi.advanceTimersByTimeAsync(RETRY_MS * 3);
    expect(keep).not.toHaveBeenCalled();
  });

  it("tries refused half innings once more when it stops, and says when they stay behind", async () => {
    const refusing: KeepResult = { stored: true, unstored: two.closed };
    keep.mockResolvedValueOnce(refusing);
    const first = createGameSaver({ store, onProblem });
    first.keep(two);
    expect(await first.stop()).toBe(true);
    expect(keep).toHaveBeenCalledTimes(2);

    keep.mockResolvedValue(refusing);
    const second = createGameSaver({ store, onProblem });
    second.keep(two);
    expect(await second.stop()).toBe(false);
    // They are tried for a minute more, and then it is over.
    await vi.advanceTimersByTimeAsync(RETRY_MS * (TRIES_ONCE_LEFT + 1));
    expect(vi.getTimerCount()).toBe(0);
  });
});
