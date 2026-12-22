import { REST_SKELETON } from "@feat/broadcast/motion/skeleton";
import type { BoneName } from "@feat/broadcast/motion/types";
import { format } from "prettier";
import { Vector3 } from "three";
import { expect, it } from "vitest";

import type { PartGeometry } from "./assets";
import { loadParts, mainBone } from "./bodyCheck.testHelper";
import { applyShapes } from "./shape";

/**
 * Measures the clothed body on the shipped models and keeps `motion/bodyOutline.json` the same as
 * them. After a change to the clothes or bodies, run this with `-u` to write the file again.
 */

const [ROWS, SECTORS, ABOVE, BELOW] = [9, 16, -0.12, 1.1];
const joint = (name: BoneName) => new Vector3(...REST_SKELETON.bones[name].position);

// The trunk is cut in three, as the spine bends.
const PARTS = {
  hips: { bone: "pelvis", start: new Vector3(0, 0.9, -0.01), end: new Vector3(0, 1.08, -0.01) },
  waist: { bone: "spine_02", start: new Vector3(0, 1.08, -0.01), end: new Vector3(0, 1.22, -0.01) },
  chest: { bone: "spine_03", start: new Vector3(0, 1.22, -0.01), end: new Vector3(0, 1.48, 0) },
  thigh: { bone: "thigh_l", start: joint("thigh_l"), end: joint("calf_l") },
  calf: { bone: "calf_l", start: joint("calf_l"), end: joint("foot_l") },
} as const;
const ARM = /^(upperarm|elbow|lowerarm|forearm|hand|shoulder)/;
const LEG = /^(thigh|knee|calf|foot|hip)/;

const STEPS = 5;
/** Points all over the triangles that belong to the trunk, or to the left leg. */
const surface = (part: PartGeometry, position: Float32Array, leg: boolean): Vector3[] => {
  const points: Vector3[] = [];
  const at = (i: number) => new Vector3().fromArray(position, i * 3);
  for (let t = 0; t < part.index.length; t += 3) {
    const corners = [...part.index.subarray(t, t + 3)];
    const bones = corners.map((i) => mainBone(part, i));
    if (bones.some((bone) => /^(upperarm|elbow|lowerarm|forearm)/.test(bone))) continue;
    if (!leg && bones.every((bone) => ARM.test(bone))) continue;
    if (leg && !bones.some((bone) => LEG.test(bone))) continue;
    const [a, b, c] = corners.map(at);
    if (leg && corners.every((i) => part.position[i * 3] <= 0)) continue;
    for (let u = 0; u <= STEPS; u++)
      for (let v = 0; v <= STEPS - u; v++)
        points.push(
          a
            .clone()
            .multiplyScalar(1 - (u + v) / STEPS)
            .addScaledVector(b, u / STEPS)
            .addScaledVector(c, v / STEPS),
        );
  }
  return points;
};

it("knows the outline of everyone's clothed body", async () => {
  const meshes = await loadParts();
  const pointsOf = (name: keyof typeof PARTS, build: Record<string, number>): Vector3[] => {
    const leg = name === "thigh" || name === "calf";
    return (leg ? ["pants"] : ["pants", "jersey"]).flatMap((part) => {
      const mesh = meshes.get(part)!;
      return surface(mesh, applyShapes(mesh, build).position, leg);
    });
  };
  const measure = (name: keyof typeof PARTS) => {
    const { start, end } = PARTS[name];
    const along = end.clone().sub(start);
    const from = new Vector3();
    const outward = (point: Vector3): number => {
      const t = from.copy(point).sub(start).dot(along) / along.lengthSq();
      from.addScaledVector(along, -t);
      return t;
    };
    const cells = Array.from({ length: ROWS * SECTORS }, () => ({ reach: 0, by: -1 }));
    pointsOf(name, {}).forEach((point, by) => {
      const t = outward(point);
      const row = Math.round(((t - ABOVE) / (BELOW - ABOVE)) * (ROWS - 1));
      if (row < 0 || row >= ROWS) return;
      const turn = ((Math.atan2(from.z, from.x) / (2 * Math.PI) + 1) % 1) * SECTORS;
      const cell = cells[row * SECTORS + (Math.round(turn) % SECTORS)];
      const reach = from.length() * 1000;
      if (reach > cell.reach) Object.assign(cell, { reach, by });
    });
    // Where the sleeves begin there is no cloth to measure: go by what is beside the gap.
    cells.forEach((cell, i) => {
      if (cell.by >= 0) return;
      const row = i - (i % SECTORS);
      for (let k = 1; k < SECTORS; k++) {
        const beside = [i + k, i - k].map((n) => cells[row + ((n - row + SECTORS) % SECTORS)]);
        const found = beside.filter(({ by }) => by >= 0);
        if (!found.length) continue;
        Object.assign(cell, found[0]);
        break;
      }
    });
    // A whole row above the leg's own cloth goes by the row below it.
    for (let i = cells.length - SECTORS - 1; i >= 0; i--)
      if (cells[i].by < 0) Object.assign(cells[i], cells[i + SECTORS]);
    /** How much farther out the same spots of the cloth are on another build. */
    const more = (shape: string): number[] => {
      const points = pointsOf(name, { [shape]: 0.7 });
      return cells.map(({ reach, by }) => {
        outward(points[by]);
        return Math.round((from.length() * 1000 - reach) / 0.7);
      });
    };
    return {
      usual: cells.map(({ reach }) => Math.round(reach)),
      heavy: more("heavy"),
      lean: more("lean"),
      power: more("power"),
    };
  };
  const parts = Object.fromEntries(
    (Object.keys(PARTS) as (keyof typeof PARTS)[]).map((name) => {
      const { bone, start, end } = PARTS[name];
      return [
        name,
        {
          bone,
          start: start.toArray(),
          end: end.toArray(),
          reach: measure(name),
        },
      ];
    }),
  );
  const wrist = joint("hand_l");
  /** A dozen points as far from each other as they can be. */
  const spread = (name: string, fingers: boolean, count: number): number[][] => {
    const mesh = meshes.get(name)!;
    const { position } = applyShapes(mesh, {});
    const points = Array.from({ length: mesh.count }, (_, i) => i)
      .filter((i) => /^(hand|fingers|thumb|index|middle|ring|pinky)/.test(mainBone(mesh, i)))
      .filter((i) => /^(index|middle|ring|pinky)/.test(mainBone(mesh, i)) === fingers)
      .map((i) => new Vector3().fromArray(position, i * 3).sub(wrist));
    if (!points.length) return [];
    const chosen = [points.reduce((a, b) => (a.length() > b.length() ? a : b))];
    while (chosen.length < count) {
      const gap = (p: Vector3) => Math.min(...chosen.map((c) => c.distanceTo(p)));
      chosen.push(points.reduce((a, b) => (gap(a) >= gap(b) ? a : b)));
    }
    return chosen.map((p) => p.toArray().map((v) => Math.round(v * 1000) / 1000));
  };
  const hands = {
    bare: { solid: spread("hand", false, 8), fingers: spread("hand", true, 10) },
    glove: { solid: spread("glove", false, 16), fingers: [] },
    mitt: { solid: spread("mitt", false, 16), fingers: [] },
  };
  const outline = { ROWS, SECTORS, ABOVE, BELOW, parts, hands };
  const text = await format(JSON.stringify(outline), { parser: "json", printWidth: 100 });
  await expect(text).toMatchFileSnapshot("../../motion/bodyOutline.json");
}, 300_000);
