import { beforeEach, describe, expect, it, vi } from "vitest";

import { CODE_CACHE, MEDIA_CACHE } from "./cacheNames";

const CODE = { path: "assets/broadcast/index-A.js", bytes: 10, hash: "a" };
const PARK = { path: "broadcast/ballpark/crowd.bin", bytes: 20, hash: "b" };

const at = (path: string) => new URL(`/${path}`, location.href).href;

/** Just enough of Cache Storage. */
const fakeCaches = () => {
  const stores = new Map<string, Map<string, string>>();
  return {
    stores,
    has: async (name: string) => stores.has(name),
    open: async (name: string) => {
      const store = stores.get(name) ?? new Map<string, string>();
      stores.set(name, store);
      return {
        match: async (url: string) => (store.has(url) ? new Response(store.get(url)) : undefined),
        put: async (url: string, response: Response) => void store.set(url, await response.text()),
        keys: async () => [...store.keys()].map((url) => ({ url })),
        delete: async ({ url }: { url: string }) => store.delete(url),
      };
    },
  };
};

let storage: ReturnType<typeof fakeCaches>;
let site: Map<string, string>;
let fetched: string[];

const publish = (files: (typeof CODE)[], page?: string) => {
  site = new Map(files.map((f) => [at(f.path), f.hash]));
  site.set(at("broadcast/offline.json"), JSON.stringify({ page, files }));
};
const paths = (name: string) => [...(storage.stores.get(name)?.keys() ?? [])];

const load = async () => {
  vi.resetModules();
  return import("./offlineCopy");
};

beforeEach(() => {
  storage = fakeCaches();
  fetched = [];
  publish([CODE, PARK]);
  vi.stubGlobal("caches", storage);
  vi.stubGlobal("fetch", async (url: string) => {
    fetched.push(url);
    const body = site.get(url);
    if (body === undefined) throw new TypeError("offline");
    return new Response(body);
  });
  return () => vi.unstubAllGlobals();
});

describe("offline copy of 3D", () => {
  it("offers the download without fetching any of it", async () => {
    const copy = await load();
    await copy.checkOffline();
    expect(copy.offlineState()).toEqual({ status: "available", bytes: 30 });
    expect(fetched).toEqual([at("broadcast/offline.json")]);
  });

  it("saves every file once and knows it later without a network", async () => {
    let copy = await load();
    await Promise.all([copy.saveOffline(), copy.saveOffline()]);
    expect(copy.offlineState()).toEqual({ status: "saved", bytes: 30 });
    expect(paths(CODE_CACHE)).toEqual([at(CODE.path)]);
    expect(paths(MEDIA_CACHE)).toContain(at(PARK.path));
    expect(fetched).toHaveLength(3);
    site.clear();
    copy = await load();
    await copy.checkOffline();
    expect(copy.offlineState()).toEqual({ status: "saved", bytes: 30 });
  });

  it("fetches only what changed, and keeps the running version's code one round longer", async () => {
    await (await load()).saveOffline();
    const next = { ...CODE, path: "assets/broadcast/index-B.js", hash: "c" };
    publish([next, PARK]);
    fetched = [];
    await (await load()).refreshOffline();
    expect(fetched).toEqual([at("broadcast/offline.json"), at(next.path)]);
    expect(paths(CODE_CACHE)).toEqual([at(CODE.path), at(next.path)]);
    publish([{ ...next, path: "assets/broadcast/index-C.js", hash: "d" }, PARK]);
    await (await load()).refreshOffline();
    expect(paths(CODE_CACHE)).toEqual([at(next.path), at("assets/broadcast/index-C.js")]);
  });

  it("leaves an older tab's copy alone until it is reloaded", async () => {
    const script = document.createElement("script");
    script.type = "module";
    script.src = "/assets/index-1.js";
    document.head.append(script);
    publish([CODE, PARK], "assets/index-1.js");
    await (await load()).saveOffline();
    const before = storage.stores.get(MEDIA_CACHE)?.get(at(PARK.path));

    publish([CODE, { ...PARK, hash: "new layout" }], "assets/index-2.js");
    let copy = await load();
    await copy.refreshOffline();
    await copy.checkOffline();
    expect(copy.offlineState().status).toBe("saved");
    expect(storage.stores.get(MEDIA_CACHE)?.get(at(PARK.path))).toBe(before);

    script.src = "/assets/index-2.js";
    copy = await load();
    await copy.refreshOffline();
    script.remove();
    expect(storage.stores.get(MEDIA_CACHE)?.get(at(PARK.path))).toBe("new layout");
  });

  it("never saves the app's page in place of a file the server no longer has", async () => {
    const list = JSON.stringify({ files: [CODE, PARK] });
    vi.stubGlobal("fetch", async (url: string) =>
      url.endsWith(".json")
        ? new Response(list)
        : new Response("<html>", { headers: { "content-type": "text/html" } }),
    );
    const copy = await load();
    await copy.saveOffline();
    expect(copy.offlineState().status).toBe("failed");
    expect(paths(CODE_CACHE)).toEqual([]);
  });

  it("never downloads for someone who has not used 3D", async () => {
    await (await load()).refreshOffline();
    expect(fetched).toEqual([]);
  });

  it("reports a download that stopped, and can finish it", async () => {
    site.delete(at(PARK.path));
    const copy = await load();
    await copy.saveOffline();
    expect(copy.offlineState().status).toBe("failed");
    publish([CODE, PARK]);
    await copy.saveOffline();
    expect(copy.offlineState().status).toBe("saved");
  });
});
