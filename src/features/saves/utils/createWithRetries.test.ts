import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { createWithRetries } from "./createWithRetries";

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
  const made = createWithRetries(create, () => true);
  await vi.advanceTimersByTimeAsync(30 * 60_000);
  create.mockResolvedValue("save");
  await vi.advanceTimersByTimeAsync(5_000);
  await expect(made).resolves.toBe("save");
});

it("gives up a minute after the game was left", async () => {
  const create = vi.fn(full);
  const made = createWithRetries(create, () => false);
  const failed = expect(made).rejects.toThrow();
  await vi.advanceTimersByTimeAsync(61_000);
  await failed;
  expect(create).toHaveBeenCalledTimes(13);
});
