import { afterEach, describe, expect, it, vi } from "vitest";

import { claimGame } from "./claimGame";

/** The part of the Web Locks API that is used, for one browser with several tabs. */
const stubLocks = () => {
  const lines = new Map<string, Promise<unknown>>();
  const request = (name: string, { signal }: { signal: AbortSignal }, task: () => unknown) => {
    const turn = (lines.get(name) ?? Promise.resolve()).then(async () => {
      // Real browsers take a moment to free a lock.
      await new Promise((resolve) => setTimeout(resolve, 5));
      if (!signal.aborted) await task();
    });
    lines.set(name, turn);
    const aborted = new Promise((_, reject) => {
      signal.addEventListener("abort", () => reject(new DOMException("Aborted", "AbortError")));
    });
    return Promise.race([turn, aborted]);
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
  });

  it("can be claimed again right after it was released, and while it is being released", async () => {
    stubLocks();
    const first = await claimGame("a");
    await first!.release();
    const second = await claimGame("a");
    expect(second).not.toBeNull();

    const third = claimGame("a");
    void second!.release();
    expect(await third).not.toBeNull();
  });

  it("waits for a page that takes its time to go away, as after a reload on a slow phone", async () => {
    stubLocks();
    const oldPage = await claimGame("a");
    setTimeout(() => void oldPage!.release(), 1_500);
    expect(await claimGame("a")).not.toBeNull();
  });

  it("lets a game be played where the browser can't tell", async () => {
    vi.stubGlobal("navigator", {});
    const claim = await claimGame("a");
    await claim!.release();
  });

  it("passes on any other failure", async () => {
    const request = () => Promise.reject(new Error("no locks here"));
    vi.stubGlobal("navigator", { locks: { request } });
    await expect(claimGame("a")).rejects.toThrow("no locks here");
  });
});
