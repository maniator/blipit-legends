import { readFileSync } from "node:fs";
import path from "node:path";
import { Texture, TextureLoader } from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { type CharacterAssets, type Level, loadCharacterAssets, type PartGeometry } from "./assets";
import { createIdentity } from "./identity";
import { MORPHS } from "./rig";
import { applyShapes } from "./shape";
import { HAT_GAP, HatLining, SKULL, tuckUnder } from "./tuck";

const FOLDER = path.resolve("public/broadcast/characters");
const STEPS = [96, 64] as const;
const LEVELS: Level[] = ["near", "mid", "far"];
/** Metres that something may stand proud of a hat before a viewer could see it. */
const ALLOWED: Record<Level, number> = { near: 0.0005, mid: 0.0015, far: 0.002 };

const PEOPLE = [
  {},
  ...MORPHS.map((name) => ({ [name]: 1 })),
  ...Array.from(
    { length: 10 },
    (_, i) => createIdentity({ id: `head-${i}`, kind: "player" }).shapes,
  ),
  ...Array.from({ length: 4 }, (_, i) => createIdentity({ id: `ump-${i}`, kind: "umpire" }).shapes),
];

let assets: CharacterAssets;
beforeAll(async () => {
  vi.stubGlobal("fetch", async (url: string) => {
    const bytes = readFileSync(path.join(FOLDER, path.basename(url)));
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
const silhouette = (part: PartGeometry, position: Float32Array): Float32Array => {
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

const HATS = ["cap", "helmet", "catcher_helmet"];
const UNDER = ["head", "hair_short", "hair_full"];

/** Directions that point out of the face rather than down the neck. */
const isFace = (cell: number): boolean => {
  const around = ((cell % STEPS[0]) / STEPS[0]) * 2 - 1;
  const up = (Math.floor(cell / STEPS[0]) / STEPS[1]) * 2 - 1;
  return Math.abs(around) < 0.25 && up > -0.55;
};

describe("headgear", () => {
  it.each(LEVELS.flatMap((l) => HATS.map((h) => [h, l] as const)))(
    "%s stays outside every head and hairstyle at the %s level",
    (hat, level) => {
      const parts = assets.levels.get(level)!;
      const worst: [number, string][] = [];
      PEOPLE.forEach((shapes, who) => {
        const worn = parts.get(hat)!;
        const { position: outside } = applyShapes(worn, shapes);
        const shell = silhouette(worn, outside);
        const lining = new HatLining(outside, worn.index);
        for (const name of UNDER) {
          const part = parts.get(name)!;
          const under = silhouette(
            part,
            tuckUnder(applyShapes(part, shapes).position, lining, HAT_GAP[level]),
          );
          let most = -1;
          let where = 0;
          under.forEach((r, cell) => {
            // Only where the hat covers this direction on all sides, so its open edge is ignored.
            const covered = [0, 1, -1, STEPS[0], -STEPS[0]].every((d) => shell[cell + d] > 0);
            if (r > 0 && covered && r - shell[cell] > most) [most, where] = [r - shell[cell], cell];
          });
          worst.push([
            most,
            `${name} person ${who} up ${Math.floor(where / 96)} around ${where % 96}`,
          ]);
        }
      });
      worst.sort((a, b) => b[0] - a[0]);
      if (process.env.SHOW_FIT) console.warn(hat, level, `${(worst[0][0] * 1000).toFixed(1)} mm`);
      expect(worst[0][0], worst[0][1]).toBeLessThan(ALLOWED[level]);
    },
    30_000,
  );

  it("keeps the catcher's cage in front of every face", () => {
    for (const level of ["near", "mid"] as const) {
      const parts = assets.levels.get(level)!;
      for (const shapes of PEOPLE) {
        const worn = [parts.get("mask")!, parts.get("head")!] as const;
        const [cage, face] = worn.map((p) => silhouette(p, applyShapes(p, shapes).position));
        const [worst, cell] = face.reduce(
          (most, r, i) =>
            cage[i] > 0 && isFace(i) && r - cage[i] > most[0] ? [r - cage[i], i] : most,
          [-1, 0],
        );
        const at = `${level}, up ${Math.floor(cell / STEPS[0])}, around ${cell % STEPS[0]}`;
        expect(worst, at).toBeLessThan(0);
      }
    }
  }, 30_000);
});
