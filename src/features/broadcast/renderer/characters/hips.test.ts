import { getMotionInfo, REST_SKELETON, sampleMotion, solvePose } from "@feat/broadcast/motion";
import { readFileSync } from "node:fs";
import path from "node:path";
import { Matrix4, Texture, TextureLoader, Vector3 } from "three";
import { afterAll, beforeAll, describe, expect, it, vi } from "vitest";

import { type CharacterAssets, type Level, loadCharacterAssets, type PartGeometry } from "./assets";
import { easeHips } from "./hips";
import { CharacterRig, RIG_BONES } from "./rig";
import { applyShapes } from "./shape";

const FOLDER = path.resolve("public/broadcast/characters");
const TROUSERS = ["pants", "pants_high"];
let assets: CharacterAssets;
beforeAll(async () => {
  vi.stubGlobal("fetch", async (url: string) => {
    const bytes = readFileSync(path.join(FOLDER, url.split("/broadcast/characters/")[1]));
    return { ok: true, arrayBuffer: async () => new Uint8Array(bytes).buffer };
  });
  vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(async () => new Texture());
  assets = await loadCharacterAssets({ quality: "high", baseUrl: "/", faces: ["male-adult-01"] }); // prettier-ignore
});
afterAll(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const partOf = (level: Level, name = "pants") => assets.levels.get(level)!.get(name)!;

const BANDS = 14;
const BAND = 0.02;
/** How far the hips reach to either side in the batting stance, by 2 cm of height from the belt down. */
const outline = (part: PartGeometry, build: Record<string, number>): number[] => {
  const pose = { side: "R", style: 0.5 } as const;
  const { duration } = getMotionInfo("bat_stance", pose);
  const rig = new CharacterRig();
  rig.apply(solvePose(sampleMotion("bat_stance", duration / 2, pose), REST_SKELETON));
  rig.root.updateMatrixWorld(true);
  const toPelvis = new Matrix4().copy(rig.root.matrixWorld).invert();
  const bones = rig.skeleton.bones.map(
    (bone, i) =>
    new Matrix4().multiplyMatrices(toPelvis, bone.matrixWorld).multiply(rig.skeleton.boneInverses[i]), // prettier-ignore
  );
  const { position } = applyShapes(part, build);
  const at = Array.from({ length: part.count }, (_, i) => {
    const sum = new Vector3();
    for (let k = i * 4; k < i * 4 + 4; k++) {
      const moved = new Vector3().fromArray(position, i * 3).applyMatrix4(bones[part.skinIndex[k]]);
      sum.addScaledVector(moved, part.skinWeight[k]);
    }
    return sum;
  });
  const reach = Array.from({ length: BANDS }, () => 0);
  // Along the edges, as the corners alone lie too far apart.
  for (let i = 0; i < part.index.length; i++) {
    const a = at[part.index[i]];
    const b = at[part.index[i % 3 === 2 ? i - 2 : i + 1]];
    for (let t = 0; t <= 1; t += 0.05) {
      const band = Math.floor((0.05 - (a.y + (b.y - a.y) * t)) / BAND);
      if (band >= 0 && band < BANDS)
        reach[band] = Math.max(reach[band], Math.abs(a.x + (b.x - a.x) * t));
    }
  }
  rig.dispose();
  return reach;
};

const BUILDS: Record<string, number>[] = [{}, { heavy: 0.8, power: 0.6 }];
const steps = (reach: number[]) => reach.slice(1).map((v, i) => v - reach[i]);

describe("hips in the batting stance", () => {
  it("leave the belt as narrow as the waist, and widen in a curve below it", () => {
    for (const name of TROUSERS)
      for (const build of BUILDS) {
        const reach = outline(partOf("near", name), build);
        const who = `${name} ${JSON.stringify(build)}`;
        // With the weights in the model files: 0.24 and 0.26. The hips stood out like a shelf.
        expect(reach[0], who).toBeLessThan(build.heavy ? 0.21 : 0.185);
        expect(Math.max(...steps(reach)), who).toBeLessThan(0.036);
      }
  });

  it("look alike from near and from further away", () => {
    for (const name of TROUSERS)
      for (const build of BUILDS) {
        const near = outline(partOf("near", name), build);
        const mid = outline(partOf("mid", name), build);
        near.forEach((reach, i) => expect(Math.abs(reach - mid[i])).toBeLessThan(0.025));
      }
  });
});

describe("weights around the hips", () => {
  it("stay whole, and the same on both sides of a texture seam", () => {
    for (const level of ["near", "mid", "far"] as const)
      for (const name of TROUSERS) {
        const part = partOf(level, name);
        const seen = new Map<string, string>();
        for (let i = 0; i < part.count; i++) {
          const weights = Array.from(part.skinWeight.subarray(i * 4, i * 4 + 4));
          expect(weights.reduce((sum, w) => sum + w, 0)).toBeCloseTo(1, 2);
          const y = part.position[i * 3 + 1];
          if (y < 0.72 || y > 1) continue;
          const at = part.position.subarray(i * 3, i * 3 + 3).join();
          const carried = weights.map((w, k) => `${part.skinIndex[i * 4 + k]}:${w.toFixed(4)}`);
          expect(seen.get(at) ?? carried.join()).toBe(carried.join());
          seen.set(at, carried.join());
        }
      }
  });

  it("change around the hips only, and never in the model file's own data", () => {
    const thigh = RIG_BONES.indexOf("thigh_l");
    const pelvis = RIG_BONES.indexOf("pelvis");
    const part = {
      count: 4,
      // Belt, hip, thigh, knee.
      position: new Float32Array([0.15, 1.1, 0, 0.17, 0.95, 0, 0.17, 0.85, 0, 0.15, 0.55, 0]),
      skinIndex: new Uint8Array([pelvis, 0, 0, 0, pelvis, 0, 0, 0, thigh, 0, 0, 0, thigh, 0, 0, 0]),
      skinWeight: new Float32Array([1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0, 1, 0, 0, 0]),
      index: new Uint16Array([0, 1, 2, 1, 2, 3]),
    } as unknown as PartGeometry;
    const eased = easeHips("pants", part);
    const own = (i: number) => eased.skinWeight[i * 4];
    expect([own(0), own(3)]).toEqual([1, 1]);
    expect(own(1)).toBeLessThan(0.95);
    expect(own(2)).toBeLessThan(0.95);
    expect(part.skinWeight[4]).toBe(1);
    expect(easeHips("hand", part)).toBe(part);
  });

  it("hold the belt, the waistband and the bottom of the jersey together", () => {
    const pelvis = RIG_BONES.indexOf("pelvis");
    for (const level of ["near", "mid"] as const)
      for (const name of ["belt", "jersey", ...TROUSERS]) {
        const part = partOf(level, name);
        for (let i = 0; i < part.count; i++) {
          const y = part.position[i * 3 + 1];
          if (y < 1.045 || y > 1.07) continue;
          let held = 0;
          for (let k = i * 4; k < i * 4 + 4; k++)
            if (part.skinIndex[k] === pelvis) held += part.skinWeight[k];
          expect(held, `${level} ${name} ${i}`).toBeGreaterThan(0.75);
        }
      }
  });

  it("leave the sleeves to the arms", () => {
    const pelvis = RIG_BONES.indexOf("pelvis");
    let sleeves = 0;
    for (const level of ["near", "mid", "far"] as const) {
      const part = partOf(level, "jersey");
      for (let i = 0; i < part.count; i++) {
        let [arm, held] = [0, 0];
        for (let k = i * 4; k < i * 4 + 4; k++) {
          if (/^(upperarm|elbow|lowerarm)/.test(RIG_BONES[part.skinIndex[k]]))
            arm += part.skinWeight[k];
          if (part.skinIndex[k] === pelvis) held += part.skinWeight[k];
        }
        if (arm < 0.5 || part.position[i * 3 + 1] > 1.26) continue;
        sleeves++;
        expect(held, `${level} ${i}`).toBeLessThan(0.01);
      }
    }
    expect(sleeves).toBeGreaterThan(10);
  });
});
