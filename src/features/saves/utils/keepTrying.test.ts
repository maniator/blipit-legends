import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { keepTrying } from "./keepTrying";

beforeEach(() => {
  vi.useFakeTimers();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});
const full = () => Promise.reject(new DOMException("", "QuotaExceededError"));

it("tries until there is room, however long the game takes", async () => {
  const create = vi.fn<() => Promise<string>>(full);
  const made = keepTrying("save", create, () => true);
  await vi.advanceTimersByTimeAsync(30 * 60_000);
  create.mockResolvedValue("save");
  await vi.advanceTimersByTimeAsync(5_000);
  await expect(made).resolves.toBe("save");
});

it("gives up a minute after the game was left", async () => {
  const create = vi.fn(full);
  const made = keepTrying("save", create, () => false);
  const failed = expect(made).rejects.toThrow();
  await vi.advanceTimersByTimeAsync(61_000);
  await failed;
  expect(create).toHaveBeenCalledTimes(13);
});

it("ends the earlier attempt when the same game is opened again", async () => {
  const create = vi.fn<() => Promise<string>>(full);
  const first = expect(keepTrying("save", create, () => true)).rejects.toThrow("took over");
  await vi.advanceTimersByTimeAsync(2_000);
  const second = keepTrying("save", create, () => true);
  create.mockResolvedValue("save");
  await vi.advanceTimersByTimeAsync(6_000);
  await first;
  await expect(second).resolves.toBe("save");
  expect(create).toHaveBeenCalledTimes(3);
});
