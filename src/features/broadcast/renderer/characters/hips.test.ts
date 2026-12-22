import { readFileSync } from "node:fs";
import path from "node:path";
import { Texture, TextureLoader } from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { type CharacterAssets, loadCharacterAssets, type PartGeometry } from "./assets";
import { easeHips, legShare } from "./hips";
import { RIG_BONES } from "./rig";

const FOLDER = path.resolve("public/broadcast/characters");
let assets: CharacterAssets;
beforeAll(async () => {
  vi.stubGlobal("fetch", async (url: string) => {
    const bytes = readFileSync(path.join(FOLDER, url.split("/broadcast/characters/")[1]));
    return { ok: true, arrayBuffer: async () => new Uint8Array(bytes).buffer };
  });
  vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(async () => new Texture());
  assets = await loadCharacterAssets({ quality: "high", baseUrl: "/" });
});
afterAll(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

/** How much of a vertex each group of bones carries. */
const carriedBy = (part: PartGeometry, i: number, bones: RegExp): number => {
  let sum = 0;
  for (let k = i * 4; k < i * 4 + 4; k++)
    if (bones.test(RIG_BONES[part.skinIndex[k]])) sum += part.skinWeight[k];
  return sum;
};

describe("cloth around the hips", () => {
  it("goes over to the leg little by little on the outside of the thigh", () => {
    expect(legShare(0.17, 1.04)).toBe(0);
    expect(legShare(0.17, 0.69)).toBe(1);
    let last = 0;
    for (let y = 1.04; y > 0.68; y -= 0.01) {
      const share = legShare(0.17, y);
      expect(share).toBeGreaterThanOrEqual(last);
      // A sudden step here is the shelf that showed at the hip in the batting stance.
      expect(share - last).toBeLessThan(0.06);
      last = share;
    }
  });

  it("keeps every vertex fully carried, at every level of detail", () => {
    for (const [level, parts] of assets.levels)
      for (const name of ["pants", "pants_high", "belt", "jersey"]) {
        const part = parts.get(name);
        if (!part) continue;
        for (let i = 0; i < part.count; i++)
          expect(carriedBy(part, i, /./), `${level} ${name} ${i}`).toBeCloseTo(1, 2);
      }
  });

  it("leaves the outside of the hip mostly on the pelvis at the height of the joint", () => {
    const pants = assets.levels.get("near")!.get("pants")!;
    let seen = 0;
    for (let i = 0; i < pants.count; i++) {
      const [x, y] = pants.position.subarray(i * 3);
      if (Math.abs(x) < 0.15 || y < 0.93 || y > 1.02) continue;
      seen++;
      expect(carriedBy(pants, i, /^thigh/)).toBeLessThan(0.1);
      expect(carriedBy(pants, i, /^(pelvis|spine)/)).toBeGreaterThan(0.25);
    }
    expect(seen).toBeGreaterThan(5);
  });

  it("changes neither the knees nor other parts, nor the model files' own data", () => {
    const bone = (name: string) => RIG_BONES.indexOf(name);
    const part = {
      count: 2,
      position: new Float32Array([0.17, 0.9, 0, 0.15, 0.55, 0]),
      skinIndex: new Uint8Array([bone("thigh_l"), 0, 0, 0, bone("thigh_l"), bone("calf_l"), 0, 0]),
      skinWeight: new Float32Array([1, 0, 0, 0, 0.5, 0.5, 0, 0]),
    } as unknown as PartGeometry;
    const eased = easeHips("pants", part);
    expect(Array.from(eased.skinWeight.slice(4))).toEqual([0.5, 0.5, 0, 0]);
    expect(carriedBy(eased, 0, /^thigh/)).toBeLessThan(0.5);
    expect(Array.from(part.skinWeight.slice(0, 4))).toEqual([1, 0, 0, 0]);
    expect(easeHips("hand", part)).toBe(part);
  });
});
