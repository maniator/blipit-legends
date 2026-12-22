import { TextureLoader } from "three";
import { afterEach, describe, expect, it, vi } from "vitest";

import { loadFaces } from "./faces";

afterEach(() => vi.restoreAllMocks());

describe("loadFaces", () => {
  it("falls back to plain people for the crowd, but never for the viewer's neighbours", async () => {
    vi.spyOn(TextureLoader.prototype, "loadAsync").mockRejectedValue(new Error("offline"));
    const plain = await loadFaces("/", 1);
    expect(plain.image.depth).toBeGreaterThan(16);
    await expect(loadFaces("/", 1, "neighbours-")).rejects.toThrow();
  });
});
