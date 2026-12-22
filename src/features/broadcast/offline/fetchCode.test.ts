import { failureReason } from "@feat/broadcast/downloadProblem";
import { beforeEach, describe, expect, it, vi } from "vitest";

import { CODE_CACHE, MEDIA_CACHE } from "./cacheNames";
import { fetchCode } from "./fetchCode";

const at = (path: string) => new URL(`/${path}`, location.href).href;
const CODE = "assets/broadcast/index-A.js";
const PICTURE = "assets/broadcast/stadium-A.js";
const LIST = at("broadcast/offline.json");
const list = JSON.stringify({
  files: [CODE, "broadcast/ballpark/crowd.bin"].map((path) => ({ path, bytes: 1, hash: "a" })),
});

let saved: Map<string, Map<string, string>>;
let site: Map<string, Response>;
let fetched: string[];

beforeEach(() => {
  saved = new Map();
  site = new Map([
    [LIST, new Response(list)],
    [at(CODE), new Response("code")],
  ]);
  fetched = [];
  vi.stubGlobal("caches", {
    has: async (name: string) => saved.has(name),
    open: async (name: string) => ({
      keys: async () => [...saved.get(name)!.keys()].map((url) => ({ url })),
      match: async (url: string) => {
        const body = saved.get(name)!.get(url);
        return body === undefined ? undefined : new Response(body);
      },
    }),
  });
  vi.stubGlobal("fetch", async (url: string) => {
    fetched.push(url);
    const response = site.get(url);
    if (!response) throw new TypeError("offline");
    return response;
  });
  return () => vi.unstubAllGlobals();
});

describe("getting the 3D code before importing it", () => {
  it("downloads the code, and nothing else 3D needs", async () => {
    await fetchCode({ picture: true });
    expect(fetched).toEqual([LIST, at(CODE)]);
  });

  it("leaves out the picture's code for radio", async () => {
    const files = [CODE, PICTURE].map((path) => ({ path, bytes: 1, hash: "a" }));
    site.set(LIST, new Response(JSON.stringify({ files })));
    site.set(at(PICTURE), new Response("code"));
    await fetchCode({ picture: false });
    expect(fetched).toEqual([LIST, at(CODE)]);
    fetched = [];
    site.set(LIST, new Response(JSON.stringify({ files })));
    site.set(at(CODE), new Response("code"));
    await fetchCode({ picture: true });
    expect(fetched).toEqual([LIST, at(CODE), at(PICTURE)]);
  });

  it("fails without a connection, and works on the next try", async () => {
    const online = site;
    site = new Map();
    await expect(fetchCode({ picture: true })).rejects.toThrow(TypeError);
    site = online;
    await expect(fetchCode({ picture: true })).resolves.toBeUndefined();
  });

  it("fails when only the code is cut off or gone from the server", async () => {
    site.delete(at(CODE));
    await expect(fetchCode({ picture: true })).rejects.toThrow(TypeError);
    site = new Map([
      [LIST, new Response(list)],
      [at(CODE), new Response("", { status: 404 })],
    ]);
    const error = await fetchCode({ picture: true }).catch((reason: unknown) => reason);
    expect(error).toBeInstanceOf(TypeError);
    // Counted as a failed download, not as a crash.
    expect(failureReason(error)).toBe("download");
  });

  it("never takes the app's own page for code", async () => {
    site.set(at(CODE), new Response("<html>", { headers: { "Content-Type": "text/html" } }));
    await expect(fetchCode({ picture: true })).rejects.toThrow(TypeError);
  });

  it("uses a complete copy on the device without asking the network", async () => {
    saved.set(CODE_CACHE, new Map([[at(CODE), "code"]]));
    saved.set(MEDIA_CACHE, new Map([[LIST, list]]));
    await fetchCode({ picture: true });
    expect(fetched).toEqual([]);
  });

  it("tries code on the device when the list was never saved", async () => {
    saved.set(CODE_CACHE, new Map([[at(CODE), "code"]]));
    site = new Map();
    await expect(fetchCode({ picture: true })).resolves.toBeUndefined();
  });

  it("does not try an older build's code, which this page cannot use", async () => {
    const script = document.createElement("script");
    script.type = "module";
    Object.defineProperty(script, "src", { value: at("assets/index-new.js") });
    vi.spyOn(document, "querySelector").mockReturnValue(script);
    saved.set(CODE_CACHE, new Map([[at("assets/broadcast/index-old.js"), "code"]]));
    const old = { page: "assets/index-old.js", files: [{ path: CODE, bytes: 1, hash: "a" }] };
    saved.set(MEDIA_CACHE, new Map([[LIST, JSON.stringify(old)]]));
    site = new Map();
    await expect(fetchCode({ picture: true })).rejects.toThrow(TypeError);
    vi.restoreAllMocks();
  });

  it("leaves a build without a list, as in development, to the import", async () => {
    site.set(LIST, new Response("<html>", { headers: { "Content-Type": "text/html" } }));
    await expect(fetchCode({ picture: true })).resolves.toBeUndefined();
  });
});
