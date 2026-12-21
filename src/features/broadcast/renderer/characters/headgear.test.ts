import { physiqueOf } from "@feat/broadcast/timeline/physique";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Texture, TextureLoader } from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { makeState } from "@test/testHelpers";

import { type CharacterAssets, type Level, loadCharacterAssets, type PartGeometry } from "./assets";
import { applyShapes } from "./shape";
import { ABOVE_EARS, HAT_GAP, HatLining, SKULL, tuckUnder } from "./tuck";

// Every head against every hat takes a while on a busy machine.
vi.setConfig({ testTimeout: 120_000, hookTimeout: 60_000 });

const FOLDER = path.resolve("public/broadcast/characters");
const STEPS = [96, 64] as const;
const LEVELS: Level[] = ["near", "mid", "far"];
/** Metres that something may stand proud of a hat before a viewer could see it. */
const ALLOWED: Record<Level, number> = { near: 0.0025, mid: 0.0025, far: 0.005 };

/** Every build that changes the shape of a hat, and a mix of players. */
const BUILDS = [
  {},
  ...["heavy", "lean", "power"].map((name) => ({ [name]: 1 })),
  ...Array.from({ length: 4 }, (_, i) => {
    const { heavy, lean, power } = physiqueOf(makeState(), null, `ump-${i}`);
    return { heavy, lean, power };
  }),
];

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

/**
 * Farthest distance from the skull's centre to a surface, for a grid of directions. Sampled over
 * the triangles, not just their corners, so a coarse hat that cuts a corner is caught.
 */
const silhouette = (part: PartGeometry, position: Float32Array, above = 0): Float32Array => {
  const reach = new Float32Array(STEPS[0] * STEPS[1]);
  const density = part.index.length > 3000 ? 6 : 12;
  for (let t = 0; t < part.index.length; t += 3) {
    const [a, b, c] = [part.index[t] * 3, part.index[t + 1] * 3, part.index[t + 2] * 3];
    for (let i = 0; i <= density; i++) {
      for (let j = 0; j <= density - i; j++) {
        const u = i / density;
        const v = j / density;
        const p = [0, 1, 2].map(
          (k) =>
            position[a + k] * (1 - u - v) + position[b + k] * u + position[c + k] * v - SKULL[k],
        );
        if (p[1] + SKULL[1] < above) continue;
        const r = Math.hypot(p[0], p[1], p[2]);
        const cell = cellOf(p, r);
        if (r > reach[cell]) reach[cell] = r;
      }
    }
  }
  return reach;
};
const cellOf = (p: number[], r: number): number => {
  const around = Math.floor(((Math.atan2(p[0], p[2]) / Math.PI + 1) / 2) * (STEPS[0] - 1e-3));
  const up = Math.floor(((p[1] / r + 1) / 2) * (STEPS[1] - 1e-3));
  return up * STEPS[0] + around;
};

/** The jaw and neck are the business of straps and collars, not of hats. */
const SCALP = 1.7;
const HATS = ["cap", "helmet", "catcher_helmet"];

/** Directions that point out of the face, below the padded brow and above the neck. */
const isFace = (cell: number): boolean => {
  const around = ((cell % STEPS[0]) / STEPS[0]) * 2 - 1;
  const up = (Math.floor(cell / STEPS[0]) / STEPS[1]) * 2 - 1;
  return Math.abs(around) < 0.25 && up > -0.55 && up < 0.1;
};

describe("headgear", () => {
  it.each(LEVELS.flatMap((l) => HATS.map((h) => [h, l] as const)))(
    "%s stays outside every head at the %s level",
    (hat, level) => {
      const worn = assets.levels.get(level)!.get(hat)!;
      const lowest = hat === "helmet" ? ABOVE_EARS : undefined;
      const worst: [number, string][] = [];
      BUILDS.forEach((shapes, build) => {
        const { position: outside } = applyShapes(worn, shapes);
        const shell = silhouette(worn, outside);
        const lining = new HatLining(outside, worn.index);
        for (const [face, { heads }] of assets.faces) {
          const head = heads.get(level)!;
          const { position } = applyShapes(head, shapes);
          const under = silhouette(
            head,
            tuckUnder(position, lining, HAT_GAP[level], lowest),
            SCALP,
          );
          let most = -1;
          let where = 0;
          under.forEach((r, cell) => {
            // Hair may stand out again just below the hat, so its open edge is left out.
            const covered = [0, 1, -1, STEPS[0], -STEPS[0], -2 * STEPS[0]].every(
              (d) => shell[cell + d] > 0,
            );
            if (r > 0 && covered && r - shell[cell] > most) [most, where] = [r - shell[cell], cell];
          });
          const at = `up ${Math.floor(where / STEPS[0])} around ${where % STEPS[0]}`;
          worst.push([most, `${face} build ${build} ${at}`]);
        }
      });
      worst.sort((a, b) => b[0] - a[0]);
      if (process.env.SHOW_FIT)
        console.warn(hat, level, `${(worst[0][0] * 1000).toFixed(1)} mm`, worst[0][1]);
      expect(worst[0][0], worst[0][1]).toBeLessThan(ALLOWED[level]);
    },
    30_000,
  );

  it("keeps the catcher's cage in front of every face", () => {
    for (const level of ["near", "mid"] as const) {
      const mask = assets.levels.get(level)!.get("mask")!;
      const cage = silhouette(mask, mask.position);
      for (const [name, { heads }] of assets.faces) {
        const head = heads.get(level)!;
        const [worst, cell] = silhouette(head, head.position).reduce(
          (most, r, i) =>
            cage[i] > 0 && isFace(i) && r - cage[i] > most[0] ? [r - cage[i], i] : most,
          [-1, 0],
        );
        const at = `${name} ${level}, up ${Math.floor(cell / STEPS[0])}, around ${cell % STEPS[0]}`;
        expect(worst, at).toBeLessThan(0.0005);
      }
    }
  }, 30_000);
});
