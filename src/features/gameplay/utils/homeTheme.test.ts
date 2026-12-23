import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { loadHomeTheme } from "./homeTheme";

const THEME = `${location.origin}/assets/main-theme-new.mp3`;
const OLD_THEME = `${location.origin}/assets/main-theme-old.mp3`;

const ctx = { decodeAudioData: vi.fn(async (bytes: ArrayBuffer) => bytes.byteLength) };
const load = () => loadHomeTheme(ctx as unknown as BaseAudioContext, THEME);

describe("loadHomeTheme", () => {
  let kept: Map<string, Response>;
  const download = vi.fn();

  beforeEach(() => {
    kept = new Map();
    const cache = {
      match: async (url: string) => kept.get(url)?.clone(),
      put: async (url: string, response: Response) => void kept.set(url, response),
      keys: async () => [...kept.keys()].map((url) => ({ url })),
      delete: async ({ url }: { url: string }) => kept.delete(url),
    };
    vi.stubGlobal("caches", { open: async () => cache });
    vi.stubGlobal("fetch", download);
    download.mockImplementation(
      async () => new Response("theme", { headers: { "content-type": "audio/mpeg" } }),
    );
  });
  afterEach(() => {
    vi.unstubAllGlobals();
    vi.clearAllMocks();
  });

  it("keeps the theme for the next visit and drops the old one", async () => {
    kept.set(OLD_THEME, new Response("old"));
    expect(await load()).toBe(5);
    await vi.waitFor(() => expect([...kept.keys()]).toEqual([THEME]));
    expect(await load()).toBe(5);
    expect(download).toHaveBeenCalledOnce();
  });

  it("does not keep a page that answers in place of the theme", async () => {
    download.mockResolvedValue(
      new Response("<html>", { headers: { "content-type": "text/html; charset=utf-8" } }),
    );
    await load();
    expect(kept.size).toBe(0);
  });

  it("still plays when the browser blocks storage", async () => {
    vi.stubGlobal("caches", { open: () => Promise.reject(new Error("blocked")) });
    expect(await load()).toBe(5);
  });

  it("downloads the theme again when the kept file can't be read", async () => {
    kept.set(THEME, new Response("broken"));
    ctx.decodeAudioData.mockRejectedValueOnce(new Error("not a sound"));
    expect(await load()).toBe(5);
    expect(download).toHaveBeenCalledOnce();
  });

  it("plays when the device has no room to keep the theme", async () => {
    vi.stubGlobal("caches", {
      open: async () => ({
        match: async () => undefined,
        put: () => Promise.reject(new DOMException("full", "QuotaExceededError")),
      }),
    });
    expect(await load()).toBe(5);
  });

  it("rejects when the theme can't be downloaded", async () => {
    download.mockResolvedValue(new Response("", { status: 503 }));
    await expect(load()).rejects.toThrow("503");
  });
});
