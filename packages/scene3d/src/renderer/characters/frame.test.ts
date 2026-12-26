import { readFileSync } from "node:fs";
import path from "node:path";
import { Texture, TextureLoader } from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { type CharacterAssets, loadCharacterAssets } from "./assets";
import { frameOf, girthOf, legOffsets } from "./frame";
import { ZONES } from "./rig";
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
  /** Widths of the clothes in centimetres, on someone of the reference height. */
  const sizes = (build: Record<string, number>) => {
    const [jersey, pants, belt] = ["jersey", "pants", "belt"].map(
      (name) => applyShapes(near(name), build).position,
    );
    return {
      deep: spread(jersey, 2, 1.26, 1.36) * 100,
      belt: spread(belt, 0, 1, 1.1) * 100,
      hips: spread(pants, 0, 0.86, 1) * 100,
    };
  };

  it("is as wide in its clothes as real ballplayers are", () => {
    // From photos of a dozen big and minor leaguers facing the camera: the trousers measure about
    // 0.21 of the height with the cap on, and the belt about 0.18.
    const { deep, belt, hips } = sizes({ power: 0.17 });
    expect(hips).toBeGreaterThan(36);
    expect(hips).toBeLessThan(40);
    expect(hips / belt).toBeLessThan(1.22);
    expect(deep).toBeLessThan(29);
  });

  it("keeps the chest of the lean deeper than their waist, and their thighs athletic", () => {
    const build = { lean: 0.5 };
    const jersey = applyShapes(near("jersey"), build).position;
    expect(spread(jersey, 2, 1.3, 1.4)).toBeGreaterThan(spread(jersey, 2, 1.12, 1.18) * 1.04);
    const pants = applyShapes(near("pants"), build).position;
    expect(spread(pants, 2, 0.72, 0.8) * 100).toBeGreaterThan(18);
  });

  it("tells a shortstop, a slugger and a heavy catcher apart", () => {
    const [short, slugger, catcher] = [
      sizes({ lean: 0.4, power: 0.05 }),
      sizes({ power: 0.6 }),
      sizes({ heavy: 0.4, power: 0.4 }),
    ];
    expect(slugger.deep).toBeGreaterThan(short.deep * 1.15);
    expect(slugger.hips).toBeGreaterThan(short.hips * 1.06);
    expect(catcher.belt).toBeGreaterThan(slugger.belt * 1.02);
    expect(girthOf({ lean: 0.4 })).toBeLessThan(girthOf({}));
  });

  it("narrows the waist below a broad chest, less so on heavy players", () => {
    const jersey = near("jersey");
    const taper = (heavy: number) => {
      const { position } = applyShapes(jersey, { heavy });
      return spread(position, 2, 1.3, 1.4) / spread(position, 2, 1.12, 1.18);
    };
    expect(taper(0)).toBeGreaterThan(1.04);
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

  it("keeps the cap's bill shallow instead of folding it down into a pointed wedge", () => {
    for (const [level, parts] of assets.levels) {
      const cap = parts.get("cap")!;
      const heights: number[] = [];
      const front: number[] = [];
      for (let i = 0; i < cap.count; i++) {
        if (cap.zone[i] !== ZONES.indexOf("bill")) continue;
        heights.push(cap.position[3 * i + 1]);
        if (cap.position[3 * i + 2] > 0.19) front.push(cap.position[3 * i]);
      }
      expect(heights.length, level).toBeGreaterThan(0);
      expect(Math.max(...heights) - Math.min(...heights), level).toBeLessThan(0.03);
      expect(front.length, level).toBeGreaterThan(0);
      expect(Math.max(...front) - Math.min(...front), level).toBeGreaterThan(0.085);
    }
  });

  /** Gumlark, 2026-12-24: "Hat brim is looking disconnected on players again..." */
  it("has the cap's bill start inside the crown all the way round, without a gap", () => {
    /** Metres between the back of the bill and the crown at its widest gap, in front of the ears. */
    const gapOf = (level: "near" | "mid", forward = 0): number => {
      const { count, position, zone } = assets.levels.get(level)!.get("cap")!;
      const isBill = (i: number) => zone[i] === ZONES.indexOf("bill");
      const all = Array.from({ length: count }, (_, i) => i);
      const deep = all.filter((i) => !isBill(i)).map((i) => position[3 * i + 2]);
      const center = (Math.max(...deep) + Math.min(...deep)) / 2;
      const at = (i: number) => {
        const [x, y] = [position[3 * i], position[3 * i + 1]];
        const z = position[3 * i + 2] - center + (isBill(i) ? forward : 0);
        return { bill: isBill(i), y, out: Math.hypot(x, z), angle: Math.atan2(x, z) };
      };
      const points = all.map(at);
      const gaps: number[] = [];
      for (let degrees = -60; degrees <= 60; degrees += 10) {
        const near = points.filter(
          ({ angle }) => Math.abs(angle - (degrees * Math.PI) / 180) < 0.12,
        );
        const back = near.filter(({ bill }) => bill).sort((a, b) => a.out - b.out)[0];
        // The crown beside it, and not the button on top.
        const crown = near.filter(({ bill, y }) => !bill && Math.abs(y - back.y) < 0.02);
        gaps.push(back.out - Math.max(...crown.map(({ out }) => out)));
      }
      return Math.max(...gaps);
    };
    // The coarsest level is only for players a few pixels tall.
    for (const level of ["near", "mid"] as const) {
      expect(gapOf(level), level).toBeLessThan(0);
      // Moved a finger's width forward, it would show.
      expect(gapOf(level, 0.015), level).toBeGreaterThan(0);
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
});
