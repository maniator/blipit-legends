import { expect, it, vi } from "vitest";

import { askToKeepGame, keepGameWhenAsked } from "./keepGame";

it("tells whether every game that listens could be saved", async () => {
  expect(await askToKeepGame()).toBe(true);
  const keep = vi.fn<() => boolean | void | Promise<boolean>>();
  const stop = keepGameWhenAsked(keep);
  expect(await askToKeepGame()).toBe(true);
  keep.mockReturnValue(false);
  expect(await askToKeepGame()).toBe(false);
  keep.mockResolvedValue(false);
  expect(await askToKeepGame()).toBe(false);
  stop();
  expect(await askToKeepGame()).toBe(true);
  expect(keep).toHaveBeenCalledTimes(3);
});
