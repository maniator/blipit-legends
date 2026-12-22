import { readFileSync } from "node:fs";
import path from "node:path";
import { Texture, TextureLoader } from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { type CharacterAssets, loadCharacterAssets } from "./assets";
import { frameOf, legOffsets, legsOf } from "./frame";
import { applyShapes } from "./shape";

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

const near = (name: string) => assets.levels.get("near")!.get(name)!;
/** Size of a part along one axis, over the vertices in a band of heights. */
const spread = (position: Float32Array, axis: number, from: number, to: number): number => {
  const values: number[] = [];
  for (let i = 0; i < position.length; i += 3)
    if (position[i + 1] > from && position[i + 1] < to) values.push(position[i + axis]);
  return Math.max(...values) - Math.min(...values);
};

describe("a ballplayer's frame", () => {
  it("widens the seat and back of what the model files hold", () => {
    const wider = (name: string, axis: number, from: number, to: number) => {
      const part = near(name);
      const { position } = applyShapes(part, {});
      return spread(position, axis, from, to) / spread(part.position, axis, from, to);
    };
    expect(wider("pants", 2, 0.88, 0.98)).toBeGreaterThan(1.08);
    expect(wider("jersey", 2, 1.3, 1.4)).toBeGreaterThan(1.05);
    expect(wider("pants", 0, 0.1, 0.13)).toBeLessThan(1.03);
  });

  it("narrows the waist below a broad chest, less so on heavy players", () => {
    const jersey = near("jersey");
    const taper = (heavy: number) => {
      const { position } = applyShapes(jersey, { heavy });
      return spread(position, 2, 1.3, 1.4) / spread(position, 2, 1.12, 1.18);
    };
    expect(taper(0)).toBeGreaterThan(1.1);
    expect(taper(1)).toBeLessThan(taper(0));
  });

  it("leaves heads, hats, hands and shoes alone", () => {
    for (const name of ["cap", "helmet", "hand", "shoe", "bat"]) {
      const { position } = applyShapes(near(name), { heavy: 0, lean: 0, power: 0 });
      const most = position.reduce(
        (n, v, i) => Math.max(n, Math.abs(v - near(name).position[i])),
        0,
      );
      expect(most, name).toBeLessThan(0.004);
    }
  });

  it("keeps the legs from growing through each other", () => {
    const pants = near("pants");
    const moved = legOffsets(pants);
    for (let i = 0; i < pants.count; i++) {
      const x = pants.position[i * 3];
      if (Math.abs(x) < 0.001) continue;
      expect(Math.sign(x + moved[i * 3] * 1.8)).toBe(Math.sign(x));
    }
  });

  it("gives heavy and powerful players more of it than lean ones", () => {
    expect(frameOf({ heavy: 0.7 })).toBeGreaterThan(frameOf({}));
    expect(frameOf({ power: 0.7 })).toBeGreaterThan(frameOf({}));
    expect(frameOf({ lean: 1 })).toBeLessThan(frameOf({}));
    expect(frameOf({ lean: 1 })).toBeGreaterThan(0);
  });

  it("does not pile a ballplayer's legs on top of the heavy build's own", () => {
    const more = (of: typeof frameOf) => of({ heavy: 0.8 }) - of({});
    expect(more(legsOf)).toBeLessThan(more(frameOf) / 3);
    expect(legsOf({ lean: 1 })).toBeGreaterThan(0);
    expect(legsOf({ power: 0.7 })).toBeGreaterThan(legsOf({}));
  });
});
