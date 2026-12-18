import { afterEach, describe, expect, it, vi } from "vitest";

import { isViewerChunk, VIEWER_CHUNK_CACHE, viewerAvailable } from "./viewerChunks";

afterEach(() => {
  document.querySelector('meta[name="broadcast-chunks"]')?.remove();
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
    vi.stubGlobal("navigator", { onLine: false, serviceWorker: { controller: {} } });
    const has = vi.fn().mockResolvedValue(false);
    const viewer = "/assets/BroadcastCanvas-test.js";
    const three = "/assets/broadcast-three-hash.js";
    const old = [
      "/assets/BroadcastCanvas-old.js",
      "/assets/broadcast-three-old.js",
      viewer + "?unrelated",
      "https://unrelated.test" + three,
    ];
    const urls = new Set(old);
    const response = new Response("export default {}", {
      headers: { "Content-Type": "text/javascript" },
    });
    const match = vi.fn(async (request: Request) => (request.url ? response : undefined));
    const keys = async () =>
      [...urls].map((path) => ({ url: new URL(path, location.origin).href }));
    vi.stubGlobal("caches", { has, open: async () => ({ keys, match }) });
    const meta = document.createElement("meta");
    meta.name = "broadcast-chunks";
    meta.content = viewer + " " + three;
    document.head.append(meta);
    expect(await viewerAvailable()).toBe(false);
    expect(has).toHaveBeenCalledWith(VIEWER_CHUNK_CACHE);
    has.mockResolvedValue(true);
    // Complete but incompatible previous release, followed by a mixed pair.
    expect(await viewerAvailable()).toBe(false);
    urls.add(viewer);
    expect(await viewerAvailable()).toBe(false);
    urls.add(three);
    expect(await viewerAvailable()).toBe(true);
    expect(match).toHaveBeenCalledWith({ url: new URL(three, location.origin).href });
    match.mockResolvedValueOnce(new Response("<html>not a module</html>"));
    expect(await viewerAvailable()).toBe(false);
    response.headers.set("date", new Date(Date.now() - 31 * 86400000).toUTCString());
    expect(await viewerAvailable()).toBe(false);
    response.headers.delete("date");
    match.mockRejectedValueOnce(new Error("Denied"));
    expect(await viewerAvailable()).toBe(false);
    meta.remove();
    expect(await viewerAvailable()).toBe(false);
    expect(isViewerChunk(viewer)).toBe(true);
    expect(isViewerChunk(three)).toBe(true);
    expect(isViewerChunk("/assets/vendor.js")).toBe(false);
  });
});
