import { afterEach, describe, expect, it, vi } from "vitest";

import { claimGame } from "./claimGame";

type Task = (lock: object | null) => unknown;

/** The part of the Web Locks API that is used, for one browser with several tabs. */
const stubLocks = () => {
  const held = new Set<string>();
  const request = async (name: string, _options: object, task: Task) => {
    if (held.has(name)) return task(null);
    held.add(name);
    try {
      return await task({ name });
    } finally {
      held.delete(name);
    }
  };
  vi.stubGlobal("navigator", { locks: { request } });
};

afterEach(() => vi.unstubAllGlobals());

describe("claimGame", () => {
  it("gives a game to one tab at a time", async () => {
    stubLocks();
    const first = await claimGame("a");
    expect(first).not.toBeNull();
    expect(await claimGame("a")).toBeNull();
    expect(await claimGame("b")).not.toBeNull();

    first!.release();
    await new Promise((resolve) => setTimeout(resolve));
    expect(await claimGame("a")).not.toBeNull();
  });

  it("lets a game be played where the browser can't tell", async () => {
    vi.stubGlobal("navigator", {});
    expect(await claimGame("a")).not.toBeNull();
  });
});
