import { describe, expect, it, vi } from "vitest";

import { eyeAt } from "../../seat/seats";
import { buildSeats, type Seat, SECTIONS } from "../stands";
import { blocks, brushesPast, leftAlone, mayScramble } from "./clearance";
import { PROP_PART, TRAY_PART } from "./clips";
import { bodyAt, BUILDS, readLibrary } from "./posing.testHelper";
import { createWalkers, stepOf } from "./walkers";

vi.setConfig({ testTimeout: 300_000 });

/** Metres round the eyes of a viewer that nobody may ever enter, whatever they do. */
const OWN_SPACE = 0.35;
/** The tallest and widest people are this much larger than they were modelled. */
const LARGEST = 1.05;
const CELL = 0.04;
/**
 * Never seen next to a viewer: people on the stairs, an arm round a friend, which goes no farther
 * than the friend, and grabbing for a ball. Other tests cover who may do those.
 */
const NOT_HERE = /^(walk|vend|arm)_|^(stoop|ball)_/;

const libraries = [await readLibrary(), await readLibrary("neighbours")];
const seats = buildSeats();
const spotOf = ({ x, y, z }: Seat): [number, number, number] => [x, y, z];

const SIDE = 140;
const part = (v: number): number => Math.round(v / CELL) + SIDE / 2;
const cellOf = (x: number, y: number, z: number): number =>
  (part(x) * SIDE + part(y)) * SIDE + part(z);
/** Cells within `OWN_SPACE` of one another, as differences between their numbers. */
const BALL = (() => {
  const steps = Math.ceil(OWN_SPACE / CELL);
  const all = Array.from({ length: steps * 2 + 1 }, (_, i) => i - steps);
  return all.flatMap((a) =>
    all.flatMap((b) =>
      all
        .filter((c) => Math.hypot(a, b, c) * CELL <= OWN_SPACE)
        .map((c) => (a * SIDE + b) * SIDE + c),
    ),
  );
})();

/**
 * Where a viewer's eyes would be too close to some part of somebody, whoever it is and whatever they
 * do, seen from the seat that person has.
 */
const tooClose = (wanted: (pose: string) => boolean, hidden: ReadonlySet<number>): Uint8Array => {
  const body = new Set<number>();
  const fill = (x: number, y: number, z: number) => body.add(cellOf(x, y, z));
  for (const library of libraries)
    library.bodies.forEach((b, i) => {
      for (const build of [BUILDS.slim, BUILDS.heavy]) {
        const model = bodyAt(library, i, Math.min(1, b.levels.length - 1), build);
        for (const pose of library.header.poses.filter(wanted))
          model.pose(pose).forEach(([x, y, z], k) => {
            if (hidden.has(model.part[k]!)) return;
            fill(x * LARGEST, y * LARGEST, z * LARGEST);
          });
      }
    });
  const cells = new Uint8Array(SIDE ** 3);
  for (const cell of body) for (const by of BALL) cells[cell + by] = 1;
  return cells;
};

/** Whether anyone in a seat that faces `yaw` could touch a point this far from it. */
const touches = (
  cells: Uint8Array,
  [dx, dy, dz]: readonly [number, number, number],
  yaw: number,
): boolean => {
  const x = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  const z = dx * Math.sin(yaw) + dz * Math.cos(yaw);
  return Math.hypot(x, z) < 2.2 && Math.abs(dy) < 2.4 && cells[cellOf(x, dy, z)] === 1;
};

/** Seats by where they are, to find those round a spot without looking at all of them. */
const around = (() => {
  const key = (x: number, z: number): string => `${Math.floor(x / 3)},${Math.floor(z / 3)}`;
  const grid = new Map<string, Seat[]>();
  for (const seat of seats) {
    const at = key(seat.x, seat.z);
    grid.set(at, [...(grid.get(at) ?? []), seat]);
  }
  return (seat: Seat): Seat[] =>
    [-3, 0, 3].flatMap((a) =>
      [-3, 0, 3].flatMap((b) => grid.get(key(seat.x + a, seat.z + b)) ?? []),
    );
})();

describe("room for a viewer in the stands", () => {
  it("keeps everyone out of their face, in every seat there is", () => {
    const hidden = new Set([TRAY_PART, PROP_PART.finger]);

    const cells = tooClose((pose) => !NOT_HERE.test(pose), hidden);
    const known = new Map<string, boolean>();
    const crowded: string[] = [];
    for (const seat of seats) {
      const eye = eyeAt(seat);
      for (const other of around(seat)) {
        if (blocks(other, spotOf(seat))) continue;
        const by = [eye[0] - other.x, eye[1] - other.y, eye[2] - other.z] as const;
        if (Math.hypot(by[0], by[2]) > 2.2) continue;
        const key = [...by, other.yaw].map((v) => v.toFixed(2)).join();
        if (!known.has(key)) known.set(key, touches(cells, by, other.yaw));
        if (known.get(key)) crowded.push(`${seat.section}:${seat.row}:${seat.x.toFixed(1)} by ${key}`); // prettier-ignore
      }
    }
    expect(seats.length).toBeGreaterThan(20_000);
    expect(crowded).toEqual([]);
  });

  it("leaves nobody talking to, or holding, a friend who is not there", () => {
    const people = [1, 1, 2, 2, 2, 3].map((party) => ({ party }));
    expect([...leftAlone(people, new Set([3]))].sort()).toEqual([2, 4]);
    expect([...leftAlone(people, new Set([1, 2]))].sort()).toEqual([0, 3]);
    expect(leftAlone(people, new Set()).size).toBe(0);
  });

  it("empties the seat itself, and leaves at most a small gap round it", () => {
    let [most, all] = [0, 0];
    for (const seat of seats) {
      const gone = around(seat).filter((other) => blocks(other, spotOf(seat)));
      expect(gone).toContain(seat);
      most = Math.max(most, gone.length);
      all += gone.length;
    }
    // Their own, those beside and behind, and the few between them and the game.
    expect(all / seats.length).toBeLessThan(16);
    expect(most).toBeLessThan(26);
  });

  it("sends nobody past on the stairs close enough to touch", () => {
    const hidden = new Set(Object.values(PROP_PART));
    const cells = tooClose((pose) => /^(walk|vend|stand_stairs)/.test(pose), hidden);
    // Someone in every aisle, both selling and passing through.
    const walkers = SECTIONS.flatMap(({ id }) =>
      createWalkers(id, 1)
        .slice(0, 2)
        .map((w) => ({ ...w, section: id })),
    );
    const paths = walkers.map((w) => Array.from({ length: 160 }, (_, k) => stepOf(w, k * 1.9)));
    const touched = new Set<string>();
    for (const seat of seats) {
      const eye = eyeAt(seat);
      walkers.forEach((walker, w) => {
        if (touched.has(`${w}`)) return;
        const { centre } = SECTIONS[walker.section]!;
        if (Math.hypot(centre[0] - seat.x, centre[2] - seat.z) > 45) return;
        const close = paths[w]!.filter((s) => Math.hypot(s.x - eye[0], s.z - eye[2]) < 2.2 && Math.abs(s.y - eye[1]) < 3); // prettier-ignore
        if (!close.length || brushesPast(walker, spotOf(seat))) return;
        if (close.some((s) => touches(cells, [eye[0] - s.x, eye[1] - s.y, eye[2] - s.z], s.yaw)))
          touched.add(`${w}`);
      });
    }
    expect([...touched]).toEqual([]);
  });

  it("lets nobody next to them join a scramble for the ball", () => {
    const [seat] = seats as [Seat];
    const joining = around(seat).filter((other) => mayScramble(other, spotOf(seat)));
    expect(joining.length).toBeGreaterThan(0);
    // People squeeze up to 1.3 m along their row.
    for (const { x, z } of joining)
      expect(Math.hypot(x - seat.x, z - seat.z)).toBeGreaterThan(1.3 + 0.9);
  });
});
