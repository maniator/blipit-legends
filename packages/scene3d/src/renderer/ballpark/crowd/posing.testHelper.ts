import "./inflate.testHelper";

import { readFileSync } from "node:fs";
import path from "node:path";
import { DataUtils, MathUtils } from "three";

import { BESIDE, BROADER, type Build, ELBOWS, HEFT, isArm, RAISED, SLIGHTEST } from "./builds";
import { plainFaces } from "./faces";
import { type CrowdLibrary, parseCrowd } from "./library";

/** Does the shader's posing on the CPU, so tests can measure where every point of a body ends up. */

export type Point = readonly [number, number, number];

export const PART = { head: 16, body: 17 } as const;

export const readLibrary = (name = "crowd"): Promise<CrowdLibrary> => {
  const file = readFileSync(
    path.resolve(__dirname, "../../../../public/broadcast/ballpark", `${name}.bin`),
  );
  return parseCrowd(file.buffer.slice(file.byteOffset, file.byteOffset + file.byteLength) as ArrayBuffer, plainFaces(1)); // prettier-ignore
};

export interface Body {
  /** Every point as it was modelled, and as it is on this build. */
  rest: Point[];
  built: Point[];
  part: number[];
  /** The bone each point mostly follows. */
  bone: number[];
  /** How far down its limb each point is, 0–1. */
  along: number[];
  /** Where each point goes; points left out of `only` stay at the origin, to save time. */
  pose(from: string, to?: string, mix?: number, only?: ReadonlySet<number>): Point[];
}

/** As photographed, and as slim and as heavy as anybody comes. */
export const BUILDS: Record<"photographed" | "slim" | "heavy", Build> = {
  photographed: { girth: 0, belly: 0 },
  slim: { girth: SLIGHTEST, belly: 0 },
  heavy: { girth: 1, belly: 1 },
};

export const bodyAt = (
  library: CrowdLibrary,
  body: number,
  level: number,
  { girth, belly }: Build = BUILDS.photographed,
): Body => {
  const g = library.bodies[body]!.levels[level]!;
  const position = g.getAttribute("position");
  const skin = g.getAttribute("skin");
  const heft = g.getAttribute("heft");
  const [neck, head] = library.header.headBones;
  const units = library.header.unitsPerMetre;
  const { width, data } = library.matrices.image as unknown as { width: number; data: Uint16Array };
  const ids = Array.from({ length: position.count }, (_, i) => i);
  const rest = ids.map((i): Point => [position.getX(i) / units, position.getY(i) / units, position.getZ(i) / units]); // prettier-ignore
  const built = rest.map(
    ([x, y, z], i): Point => [
      x + heft.getX(i) * girth * HEFT,
      y + heft.getY(i) * girth * HEFT,
      z + (heft.getZ(i) * girth + heft.getW(i) * belly) * HEFT,
    ],
  );
  const broader = ids.map((i) => {
    const carried = skin.getX(i) === neck || skin.getX(i) === head;
    return carried ? 1 : 1 + BROADER * girth;
  });
  const place = (name: string, only?: ReadonlySet<number>): Point[] => {
    const row = body * library.poseCount + library.pose(name);
    const m = Float32Array.from({ length: library.header.bones * 12 }, (_, k) =>
      DataUtils.fromHalfFloat(data[row * width * 4 + k]!),
    );
    const by = (bone: number, [x, y, z]: Point, r: number): number => {
      const o = bone * 12 + r * 4;
      return m[o]! * x + m[o + 1]! * y + m[o + 2]! * z + m[o + 3]!;
    };
    return ids.map((i) => {
      if (only && !only.has(i)) return [0, 0, 0];
      const share = level < 2 && skin.getZ(i) < 254 ? skin.getZ(i) / 255 : 1;
      const at = (r: number): number =>
        by(skin.getX(i), built[i]!, r) * share + by(skin.getY(i), built[i]!, r) * (1 - share);
      const x = at(0) * broader[i]!;
      const beside = isArm(skin.getX(i)) ? MathUtils.smoothstep(Math.abs(x), ...BESIDE) : 0;
      const along = position.getW(i) % 32 > 15.5 ? skin.getW(i) / 255 : 1;
      const low = 1 - MathUtils.smoothstep(at(1), ...RAISED);
      return [x + Math.sign(x) * ELBOWS * girth * along * beside * low, at(1), at(2)];
    });
  };
  return {
    rest,
    built,
    part: ids.map((i) => position.getW(i) % 32),
    bone: ids.map((i) => skin.getX(i)),
    along: ids.map((i) => skin.getW(i) / 255),
    pose: (from, to = from, mix = 0, only) => {
      const a = place(from, only);
      if (!mix) return a;
      const b = place(to, only);
      return a.map((p, i): Point => [0, 1, 2].map((r) => p[r]! * (1 - mix) + b[i]![r]! * mix) as unknown as Point); // prettier-ignore
    },
  };
};

export const gap = (a: Point, b: Point): number => Math.hypot(a[0] - b[0], a[1] - b[1], a[2] - b[2]); // prettier-ignore
