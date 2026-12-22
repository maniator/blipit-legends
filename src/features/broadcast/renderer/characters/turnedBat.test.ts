import { Vector3 } from "three";
import { afterAll, beforeAll, expect, it, vi } from "vitest";

import type { PartGeometry } from "./assets";
import { loadParts } from "./bodyCheck.testHelper";
import { turnedBat } from "./turnedBat";

let [drawn, made]: PartGeometry[] = [];
beforeAll(async () => {
  drawn = (await loadParts()).get("bat")!;
  made = turnedBat(drawn);
});
afterAll(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const at = (values: ArrayLike<number>, i: number) =>
  new Vector3(values[i * 3], values[i * 3 + 1], values[i * 3 + 2]);
const heights = (part: PartGeometry) =>
  Array.from({ length: part.count }, (_, i) => part.position[i * 3 + 1]);

it("is as long as the bat it stands for, and within the rules", () => {
  expect(Math.min(...heights(made))).toBeCloseTo(Math.min(...heights(drawn)), 2);
  expect(Math.max(...heights(made))).toBeCloseTo(Math.max(...heights(drawn)), 2);
  // Rule 3.02: no more than 2.61 inches across and 42 inches long.
  const thickest = Math.max(
    ...Array.from({ length: made.count }, (_, i) =>
      Math.hypot(at(made.position, i).x, at(made.position, i).z),
    ),
  );
  expect(thickest * 2).toBeLessThanOrEqual(2.61 * 0.0254);
});

it("is round and faces outward everywhere", () => {
  for (let t = 0; t < made.index.length; t += 3) {
    const [a, b, c] = [0, 1, 2].map((k) => at(made.position, made.index[t + k]));
    const face = b.clone().sub(a).cross(c.clone().sub(a));
    // Next to the two ends' middles half of the triangles have no width.
    if (face.length() < 1e-9) continue;
    const normal = [0, 1, 2].reduce(
      (n, k) => n.add(at(made.normal, made.index[t + k])),
      new Vector3(),
    );
    expect(face.normalize().dot(normal.normalize())).toBeGreaterThan(0.6);
  }
});

it("weighs little enough for a phone, and is made only once", () => {
  expect(made.index.length / 3).toBeLessThan(1300);
  expect(turnedBat(drawn)).toBe(made);
});
