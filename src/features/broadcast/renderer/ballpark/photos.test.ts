import { existsSync } from "node:fs";
import { Texture, TextureLoader } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";

import { FACADES, loadPhotos } from "./photos";

afterEach(() => vi.restoreAllMocks());

describe("photos", () => {
  it("asks only for pictures that are shipped", async () => {
    const load = vi.spyOn(TextureLoader.prototype, "loadAsync").mockRejectedValue(new Error("no"));
    await loadPhotos("/app/", 4, "day");
    await loadPhotos("/app/", 4, "sunset");
    expect(load).toHaveBeenCalledTimes(10);
    for (const [url] of load.mock.calls) {
      expect(url).toMatch(/^\/app\/broadcast\//);
      expect(existsSync(`public${url.slice("/app".length)}`)).toBe(true);
    }
  });

  it("downloads no sky at night, when the painted one is used", async () => {
    const load = vi.spyOn(TextureLoader.prototype, "loadAsync").mockRejectedValue(new Error("no"));
    await loadPhotos("/", 1, "night");
    expect(load.mock.calls.filter(([url]) => url.includes("skies"))).toEqual([]);
  });

  it("falls back to an average that leaves the painted colours alone", async () => {
    vi.spyOn(TextureLoader.prototype, "loadAsync").mockRejectedValue(new Error("offline"));
    const photos = await loadPhotos("/", 1, "day");
    expect(photos.sky).toBeNull();
    const [level] = (photos.grass.image as { data: Uint8Array }).data;
    const linear = ((level! / 255 + 0.055) / 1.055) ** 2.4;
    expect(linear * 4).toBeCloseTo(1, 1);
    expect(photos.facades.image.depth).toBe(FACADES.length);
    photos.dispose();
  });

  it("frees every picture", async () => {
    const pictures: Texture<HTMLImageElement>[] = [];
    vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation((url) => {
      if (url.includes("facades")) return Promise.reject(new Error("no"));
      pictures.push(new Texture<HTMLImageElement>());
      return Promise.resolve(pictures.at(-1)!);
    });
    const photos = await loadPhotos("", 1, "day");
    const freed = vi.fn();
    pictures.forEach((p) => p.addEventListener("dispose", freed));
    photos.dispose();
    expect(freed).toHaveBeenCalledTimes(4);
  });
});
