import { readFileSync } from "node:fs";
import path from "node:path";
import { Quaternion, Texture, TextureLoader, Vector3 } from "three";
import { beforeAll, expect, it, vi } from "vitest";

import { loadCharacterAssets, type PartGeometry } from "./assets";
import { clearOfLeg, depthIn, measureLegs } from "./clearance";
import { applyShapes } from "./shape";

const FOLDER = path.resolve("public/broadcast/characters");
const BUILDS = [
  { heavy: 0, power: 0.2 },
  { heavy: 0.5, power: 0.6 },
  { heavy: 0, power: 0.95 },
];
const OUT = new Vector3(1, 0, 0);
let pants: PartGeometry;

beforeAll(async () => {
  vi.stubGlobal("fetch", async (url: string) => {
    const bytes = readFileSync(path.join(FOLDER, url.split("/broadcast/characters/")[1]));
    return { ok: true, arrayBuffer: async () => new Uint8Array(bytes).buffer };
  });
  vi.spyOn(TextureLoader.prototype, "loadAsync").mockImplementation(async () => new Texture());
  const assets = await loadCharacterAssets({ quality: "high", baseUrl: "/", faces: ["male-adult-01"] }); // prettier-ignore
  pants = assets.levels.get("mid")!.get("pants")!;
});

const posed = (build: Record<string, number>) => {
  const legs = measureLegs(pants, build);
  return (["thigh_l", "calf_l"] as const).map((name) => ({
    limb: legs[name],
    at: legs[name].start.clone(),
    turn: new Quaternion(),
  }));
};

it("knows where the outside of the thigh is, to a centimetre and a half", () => {
  for (const build of BUILDS) {
    const { position } = applyShapes(pants, build);
    const { thigh_l: thigh } = measureLegs(pants, build);
    for (let i = 0; i < position.length; i += 3) {
      const [x, y, z] = position.subarray(i, i + 3);
      if (x < 0.17 || y < 0.62 || y > 0.9) continue;
      expect(Math.abs(depthIn(thigh, new Vector3(x, y, z), new Vector3()))).toBeLessThan(0.015);
    }
  }
});

it("moves a bat that hangs in the leg to its surface, and leaves others alone", () => {
  for (const build of BUILDS) {
    const legs = posed(build);
    const hand = new Vector3(0.27, 1.0, 0.02);
    const along = clearOfLeg(new Vector3(-0.12, -1, 0).normalize(), hand, legs, OUT);
    for (let from = 0.2; from < 0.72; from += 0.04)
      for (const { limb } of legs)
        expect(
          depthIn(limb, hand.clone().addScaledVector(along, from), new Vector3()),
        ).toBeLessThan(0.004);
    const free = new Vector3(0.4, -1, 0.3).normalize();
    expect(clearOfLeg(free.clone(), hand, legs, OUT).angleTo(free)).toBeLessThan(1e-6);
  }
});
