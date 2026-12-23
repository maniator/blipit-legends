import { createHash } from "node:crypto";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { createVoicePack } from "./pack";

const sha256 = (text: string) => createHash("sha256").update(text).digest("hex");
const BASE = "/broadcast/voices/";

let isFull = false;
/** A file that there is no room for. */
let tooBig = "nothing";

const createFakeCaches = () => {
  let diskIsFull = false;
  const stores = new Map<string, Map<string, Response>>();
  return {
    stores,
    fill: () => void (diskIsFull = true),
    open: async (name: string) => {
      const store = stores.get(name) ?? new Map<string, Response>();
      stores.set(name, store);
      return {
        match: async (key: string) => store.get(key)?.clone(),
        put: async (key: string, value: Response) => {
          if (diskIsFull) throw new DOMException("Unexpected internal error.", "UnknownError");
          if (isFull || key.endsWith(tooBig))
            throw new DOMException("no room", "QuotaExceededError");
          store.set(key, value);
        },
        keys: async () => [...store.keys()],
        delete: async (key: string) => store.delete(key),
      };
    },
    has: async (name: string) => stores.has(name),
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  };
};

describe("voice pack", () => {
  const content: Record<string, string> = { "a.bin": "alpha", "b.bin": "bravo!" };
  let site: Record<string, string>;
  let offline: boolean;
  let fetched: string[];
  let fakeCaches: ReturnType<typeof createFakeCaches>;

  const publish = (version: string) => {
    const files = Object.entries(content).map(([name, text]) => ({
      name,
      bytes: text.length,
      sha256: sha256(text),
    }));
    site = { ...content, "manifest.json": JSON.stringify({ version, files }) };
  };

  beforeEach(() => {
    publish("1");
    offline = isFull = false;
    fetched = [];
    fakeCaches = createFakeCaches();
    vi.stubGlobal("Worker", class {});
    vi.stubGlobal("caches", fakeCaches);
    vi.stubGlobal("fetch", async (url: string) => {
      if (offline) throw new TypeError("offline");
      const name = url.slice(BASE.length);
      fetched.push(name);
      // Like the production host: unknown paths answer 200 with the app's HTML.
      return new Response(site[name] ?? "<!doctype html>");
    });
  });
  afterEach(() => void vi.unstubAllGlobals());

  it("downloads once, reports progress, then works offline", async () => {
    const pack = createVoicePack();
    expect(await pack.check()).toEqual({ status: "available", bytes: 11 });
    const seen: string[] = [];
    pack.subscribe((s) => seen.push(s.status));
    expect((await pack.download()).status).toBe("ready");
    expect(seen).toContain("downloading");

    offline = true;
    const later = createVoicePack();
    expect((await later.check()).status).toBe("ready");
    expect(await (await later.read("b.bin")).text()).toBe("bravo!");
  });

  it("is unavailable when the build has no pack", async () => {
    site = {};
    expect(await createVoicePack().check()).toEqual({ status: "unavailable" });
  });

  it("refuses a damaged file, keeps the good ones and resumes", async () => {
    site["b.bin"] = "brav0!";
    const pack = createVoicePack();
    await pack.check();
    expect((await pack.download()).status).toBe("failed");
    site["b.bin"] = "bravo!";
    fetched = [];
    expect((await pack.download()).status).toBe("ready");
    expect(fetched).toEqual(["b.bin"]);
  });

  it("fetches only what a new version changed", async () => {
    await createVoicePack().download();
    fetched = [];
    content["b.bin"] = "bravo two";
    publish("2");
    const pack = createVoicePack();
    expect(await pack.check()).toEqual({ status: "available", bytes: 9 });
    expect(await pack.download()).toEqual({ status: "ready", bytes: 14 });
    expect(fetched).toEqual(["manifest.json", "b.bin"]);
    expect(await (await pack.read("a.bin")).text()).toBe("alpha");
    content["b.bin"] = "bravo!";
  });

  it("clears an older version even when there is no room to move its files over", async () => {
    await createVoicePack().download();
    const [old] = [...fakeCaches.stores.keys()].filter((name) => name.endsWith("-1"));
    content["b.bin"] = "bravo two";
    publish("2");
    // The list itself still fits, as it does in a browser where only the big files do not.
    const index = await fakeCaches.open("ballgame-booth-voices-index");
    await index.put(`${BASE}manifest.json`, new Response(site["manifest.json"]));
    offline = isFull = true;
    expect((await createVoicePack().check()).status).toBe("available");
    expect(fakeCaches.stores.has(old)).toBe(false);
    content["b.bin"] = "bravo!";
  });

  it("keeps the files that fit when one does not", async () => {
    await createVoicePack().download();
    publish("2");
    tooBig = "a.bin";
    const pack = createVoicePack();
    expect(await pack.check()).toEqual({ status: "available", bytes: 5 });
    expect(await (await pack.read("b.bin")).text()).toBe("bravo!");
    tooBig = "nothing";
  });

  it("does not call an older version ready, offline, when it lacks a voice we need", async () => {
    await createVoicePack().download();
    offline = true;
    expect((await createVoicePack().check()).status).toBe("ready");
    expect((await createVoicePack(BASE, ["a.bin"]).check()).status).toBe("ready");
    expect((await createVoicePack(BASE, ["a.bin", "c.bin"]).check()).status).toBe("unavailable");
    expect([...fakeCaches.stores.keys()].some((name) => name.endsWith("-1"))).toBe(true);
  });

  it("says so when the device is full", async () => {
    const pack = createVoicePack();
    await pack.check();
    fakeCaches.fill();
    expect(await pack.download()).toMatchObject({ status: "failed", noSpace: true });
  });

  it("clears an older version and can be removed", async () => {
    const pack = createVoicePack();
    await pack.check();
    await pack.download();
    publish("2");
    expect((await createVoicePack().check()).status).toBe("ready");
    expect([...fakeCaches.stores.keys()].some((k) => k.endsWith("-1"))).toBe(false);
    await pack.remove();
    expect(pack.getState().status).toBe("available");
  });
});
