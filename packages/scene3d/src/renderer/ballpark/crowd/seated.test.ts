import { describe, expect, it, vi } from "vitest";

import { CHAIR } from "../seats";
import { bodyAt, BUILDS, gap, PART, type Point, readLibrary } from "./posing.testHelper";

vi.setConfig({ testTimeout: 300_000 });

/** Every person, slim and heavy, in every pose they have in a seat, measured against the chairs round them. */

const libraries = [await readLibrary(), await readLibrary("neighbours")];
const everyone = libraries.flatMap((library) =>
  library.bodies.flatMap((b, i) =>
    // A point moves in a straight line from slim to heavy, so everybody else is in between.
    (["slim", "heavy"] as const).map((build) => ({
      name: `${b.name}, ${build}`,
      library,
      body: bodyAt(library, i, 0, BUILDS[build]),
    })),
  ),
);
const poses = libraries[0]!.header.poses.filter((p) => !/^(walk|vend|stoop)_|stand_stairs/.test(p));
const seated = poses.filter((p) => p.startsWith("sit"));
/** Rise and depth from one row to the next, in metres, where the seats are steep and where flat. */
const ROWS = [
  { rise: 0.2, tread: 0.84 },
  { rise: 0.36, tread: 0.82 },
  { rise: 0.46, tread: 0.82 },
];
/** Cloth gives this much. */
const SOFT = 0.03;

const backAt = (y: number): number => {
  const k = CHAIR.back.findIndex(([, top]) => y <= top);
  const [z0, y0] = CHAIR.back[Math.max(0, k - 1)]!;
  const [z1, y1] = CHAIR.back[Math.max(1, k)]!;
  return z0 + ((z1 - z0) * (y - y0)) / (y1 - y0);
};
const [, LOW] = CHAIR.back[0];
const [, HIGH] = CHAIR.back[2];
const besideBack = ([x, y]: Point): boolean => y > LOW && y < HIGH && Math.abs(x) < 0.235;

const skin = (
  { body }: (typeof everyone)[number],
  pose: string,
): { points: Point[]; along: (k: number) => number } => {
  const all = body.pose(pose);
  const own = all.flatMap((_, k) => (body.part[k]! >= PART.head ? [k] : []));
  return { points: own.map((k) => all[k]!), along: (k) => body.along[own[k]!]! };
};

describe("people in their seats", () => {
  it("has the same poses for everybody", () => {
    expect(libraries[1]!.header.poses).toEqual(libraries[0]!.header.poses);
  });

  it.each(poses)("keeps clear of their own chair back and the one in front: %s", (pose) => {
    for (const person of everyone) {
      const { points } = skin(person, pose);
      const own = Math.min(...points.filter(besideBack).map(([, y, z]) => z - backAt(y)));
      expect(own, `${person.name}, own chair`).toBeGreaterThan(-SOFT / 2);
      for (const { rise, tread } of ROWS) {
        const front = points
          .map(([x, y, z]): Point => [x, y + rise, z - tread])
          .filter(besideBack)
          .map(([, y, z]) => backAt(y) - CHAIR.thick - z);
        expect(Math.min(...front, 1), `${person.name}, row in front`).toBeGreaterThan(-SOFT);
      }
    }
  });

  it("stops short of the railing in the first row", () => {
    for (const person of everyone)
      for (const pose of poses.filter((p) => p.startsWith("sit") || p === "stand")) {
        const low = skin(person, pose).points.filter(([, y]) => y < 0.72);
        expect(Math.max(...low.map(([, , z]) => z)), `${person.name}, ${pose}`).toBeLessThan(0.465);
      }
  });

  it("sits on the seat, neither above it nor through it", () => {
    for (const person of everyone)
      for (const pose of seated) {
        const under = skin(person, pose).points.filter(
          ([x, y, z]) => Math.abs(x) < 0.2 && z > -0.15 && z < 0.1 && y > 0.3,
        );
        const lowest = Math.min(...under.map(([, y]) => y));
        expect(lowest, `${person.name}, ${pose}`).toBeLessThan(0.485);
        expect(lowest, `${person.name}, ${pose}`).toBeGreaterThan(0.3);
      }
  });

  it("brings both palms together in every clap", () => {
    for (const pose of poses.filter((p) => /clap.*shut/.test(p)))
      for (const person of everyone) {
        const { points, along } = skin(person, pose);
        // Past the wrist, where the hands are.
        const hands = points.filter(([, y], k) => along(k) > 0.8 && y > 0.6);
        const [left, right] = [1, -1].map((side) => {
          // A clap may be off to one side, so split them where they meet.
          const middle = hands.reduce((sum, [x]) => sum + x, 0) / hands.length;
          return hands.filter(([x]) => (x - middle) * side > 0);
        });
        let nearest = Infinity;
        for (const a of left!) for (const b of right!) nearest = Math.min(nearest, gap(a, b));
        expect(nearest, `${person.name}, ${pose}`).toBeLessThan(0.05);
      }
  });

  it("rests idle hands on something", () => {
    for (const pose of ["sit", "sit_lap", "sit_knees"])
      for (const person of everyone) {
        const { points, along } = skin(person, pose);
        for (const side of [1, -1]) {
          const hand = points.filter(([x, y], k) => along(k) > 0.86 && y > 0.45 && x * side > 0.02);
          if (!hand.length) continue;
          const legs = points.filter(([, y, z], k) => along(k) < 0.5 && y < 0.75 && z > -0.1);
          let nearest = Infinity;
          for (const a of hand) for (const b of legs) nearest = Math.min(nearest, gap(a, b));
          expect(nearest, `${person.name}, ${pose}`).toBeLessThan(0.06);
        }
      }
  });
});
