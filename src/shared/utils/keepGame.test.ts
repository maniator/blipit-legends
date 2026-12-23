import { expect, it, vi } from "vitest";

import { askToKeepGame, keepGameWhenAsked } from "./keepGame";

it("tells whether every game that listens could be saved", () => {
  expect(askToKeepGame()).toBe(true);
  const keep = vi.fn<() => boolean | void>();
  const stop = keepGameWhenAsked(keep);
  expect(askToKeepGame()).toBe(true);
  keep.mockReturnValue(false);
  expect(askToKeepGame()).toBe(false);
  stop();
  expect(askToKeepGame()).toBe(true);
  expect(keep).toHaveBeenCalledTimes(2);
});
