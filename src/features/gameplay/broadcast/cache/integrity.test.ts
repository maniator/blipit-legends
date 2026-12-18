import { createHash, webcrypto } from "node:crypto";
import { readdirSync, readFileSync } from "node:fs";
import { join, relative, resolve } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { BROADCAST_ASSET_DIGESTS } from "./assetDigests";
import { isVerifiedBroadcastAsset } from "./integrity";

const root = resolve("public");
const files = readdirSync(join(root, "broadcast"), { recursive: true, withFileTypes: true })
  .filter((entry) => entry.isFile())
  .map((entry) => join(entry.parentPath, entry.name));

const responseWith = (bytes: Uint8Array) => new Response(Uint8Array.from(bytes));

describe("broadcast cache integrity", () => {
  beforeEach(() => vi.stubGlobal("crypto", webcrypto));
  afterEach(() => vi.unstubAllGlobals());
  it("includes an exact hash for every shipped asset", () => {
    expect(Object.keys(BROADCAST_ASSET_DIGESTS).sort()).toEqual(
      files.map((file) => `/${relative(root, file).replaceAll("\\", "/")}`).sort(),
    );
    for (const file of files) {
      expect(BROADCAST_ASSET_DIGESTS[`/${relative(root, file).replaceAll("\\", "/")}`]).toBe(
        createHash("sha256").update(readFileSync(file)).digest("hex"),
      );
    }
  });

  it("accepts real GLB and rejects same-length corruption even with intact header", async () => {
    const path = "/broadcast/players/v1/player.glb";
    const bytes = readFileSync(join(root, path));
    const url = `https://game.example${path}`;
    // A typed-array BodyInit preserves actual bytes, including across DOM
    // test-environment realms. Assert the original response is not consumed.
    const response = responseWith(bytes);
    expect(await isVerifiedBroadcastAsset(url, response)).toBe(true);
    expect(
      createHash("sha256")
        .update(new Uint8Array(await response.arrayBuffer()))
        .digest("hex"),
    ).toBe(BROADCAST_ASSET_DIGESTS[path]);
    bytes.fill(0, 20, 100);
    expect(await isVerifiedBroadcastAsset(url, responseWith(bytes))).toBe(false);
    expect(await isVerifiedBroadcastAsset(url, new Response("missing", { status: 404 }))).toBe(
      false,
    );
  });

  it("does not cache HTML rewrites or foreign/unlisted assets", async () => {
    const url = "https://game.example/broadcast/stadium/v1/grass-color.webp";
    expect(
      await isVerifiedBroadcastAsset(
        url,
        new Response("<html>", { headers: { "content-type": "text/html" } }),
      ),
    ).toBe(false);
    expect(await isVerifiedBroadcastAsset(`${url}.unlisted`, new Response("other"))).toBe(false);
  });
});
