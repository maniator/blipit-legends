import { afterEach, describe, expect, it, vi } from "vitest";

import { isViewerChunk, VIEWER_CHUNK_CACHE, viewerAvailable } from "./viewerChunks";

afterEach(() => {
  vi.unstubAllGlobals();
});

describe("optional broadcast viewer", () => {
  it("does not touch caches for an online import", async () => {
    vi.stubGlobal("navigator", { onLine: true });
    const has = vi.fn();
    vi.stubGlobal("caches", { has });
    expect(await viewerAvailable()).toBe(true);
    expect(has).not.toHaveBeenCalled();
  });
  it("avoids poisoning the module map with cold, interrupted and denied offline loads", async () => {
    vi.stubGlobal("navigator", { onLine: false });
    const has = vi.fn().mockResolvedValue(false);
    const keys = vi.fn();
    vi.stubGlobal("caches", { has, open: async () => ({ keys }) });
    expect(await viewerAvailable()).toBe(false);
    expect(has).toHaveBeenCalledWith(VIEWER_CHUNK_CACHE);
    has.mockResolvedValue(true);
    const viewer = { url: "https://example.com/assets/BroadcastCanvas-test.js" };
    const three = { url: "https://example.com/assets/broadcast-three-hash.js" };
    keys.mockResolvedValue([viewer]);
    expect(await viewerAvailable()).toBe(false);
    keys.mockResolvedValue([three, viewer]);
    expect(await viewerAvailable()).toBe(true);
    keys.mockRejectedValue(new Error("Denied"));
    expect(await viewerAvailable()).toBe(false);
    expect(isViewerChunk(new URL(viewer.url).pathname)).toBe(true);
    expect(isViewerChunk(new URL(three.url).pathname)).toBe(true);
    expect(isViewerChunk("/assets/vendor.js")).toBe(false);
  });
});
