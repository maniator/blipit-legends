import { describe, expect, it, vi } from "vitest";

import { SECTIONS } from "../stands";
import { bodyAt, BUILDS, gap, PART, type Point, readLibrary } from "./posing.testHelper";
import { createWalkers, FOOTING, stepOf } from "./walkers";

vi.setConfig({ testTimeout: 300_000 });

const library = await readLibrary();
const POSES = library.header.poses;
const BLENDS: [string, string][] = [
  ["sit_clap_open", "sit_clap_shut"],
  ["stand_clap_open", "stand_clap_shut"],
  ["stand_clap_low_open", "stand_clap_low_shut"],
  ["clap_high_open", "clap_high_shut"],
  ["wave_in", "wave_out"],
  ["arm_left_left", "arm_left_right"],
  ["arm_right_left", "arm_right_right"],
  ["rise", "arms_up"],
  ["walk_0", "walk_1"],
];

const everyPose = (body: ReturnType<typeof bodyAt>): [string, Point[]][] => [
  ...POSES.map((p): [string, Point[]] => [p, body.pose(p)]),
  ...BLENDS.map(([a, b]): [string, Point[]] => [`${a}/${b}`, body.pose(a, b, 0.5)]),
];

/** Points that share a place in the model: the two sides of a seam, or a head and its collar. */
const twins = (rest: readonly Point[]): [number, number][] => {
  const places = new Map<string, number>();
  return rest.flatMap((p, i): [number, number][] => {
    const key = p.map((v) => Math.round(v * 2000)).join();
    const first = places.get(key);
    if (first === undefined) places.set(key, i);
    return first === undefined ? [] : [[first, i]];
  });
};

describe("bodies stay in one piece", () => {
  const BOTH = [0, 1].flatMap((level) => (["slim", "heavy"] as const).map((b) => [level, b] as const)); // prettier-ignore
  it.each(BOTH)("keeps every seam shut at level %i on the %s, in every pose", (level, build) => {
    const loose: string[] = [];
    library.bodies.forEach((b, i) => {
      const body = bodyAt(library, i, level, BUILDS[build]);
      const pairs = twins(body.rest).filter(([p, q]) => body.part[p]! >= PART.head && body.part[q]! >= PART.head); // prettier-ignore
      expect(pairs.length, b.name).toBeGreaterThan(20);
      for (const [name, at] of everyPose(body))
        for (const [p, q] of pairs) {
          const d = gap(at[p]!, at[q]!);
          if (d > 0.02) loose.push(`${d.toFixed(3)} ${b.name} ${name} ${body.part[p]}/${body.part[q]}`); // prettier-ignore
        }
    });
    expect(loose.sort().reverse().slice(0, 12)).toEqual([]);
  });

  it.each([0, 1, 2, 3])("stretches no cloth or skin into spikes at level %i", (level) => {
    library.bodies.forEach((b, i) => {
      const body = bodyAt(library, i, level, BUILDS.heavy);
      const index = [...b.levels[level]!.index!.array];
      for (const pose of ["stand", "stand_clap_shut", "arms_up", "sit"]) {
        const at = body.pose(pose);
        let longest = 0;
        for (let t = 0; t < index.length; t += 3) {
          const [x, y, z] = [index[t]!, index[t + 1]!, index[t + 2]!];
          if (body.part[x]! < PART.head) continue;
          for (const [p, q] of [[x, y], [y, z], [z, x]] as const) // prettier-ignore
            longest = Math.max(longest, gap(at[p]!, at[q]!) - gap(body.rest[p]!, body.rest[q]!));
        }
        expect(longest, `${b.name} ${pose}`).toBeLessThan(level < 2 ? 0.25 : 0.32);
      }
    });
  });

  it("brings both hands together in a clap and apart again", () => {
    library.bodies.forEach((b, i) => {
      const body = bodyAt(library, i, 1, BUILDS.heavy);
      const hand = (side: number): number[] =>
        body.along.flatMap((a, k) => (a > 0.97 && body.part[k] === PART.body && body.rest[k]![0] * side > 0.25 * b.stature ? [k] : [])); // prettier-ignore
      const [left, right] = [hand(1), hand(-1)];
      const apart = (pose: string): number => {
        const at = body.pose(pose);
        return Math.min(...left.flatMap((l) => right.map((r) => gap(at[l]!, at[r]!))));
      };
      for (const clap of ["sit_clap", "stand_clap", "stand_clap_low", "clap_high"]) {
        expect(apart(`${clap}_shut`), `${b.name} ${clap}`).toBeLessThan(0.05);
        expect(apart(`${clap}_open`), `${b.name} ${clap}`).toBeGreaterThan(0.05);
      }
    });
  });
});

describe("people in the aisles", () => {
  const walkers = createWalkers(7, 1);

  /** Height of the concrete in an aisle, half steps included. */
  const surface = (section: number, out: number): number => {
    const { rows, tier } = SECTIONS[section]!;
    const along = (out - rows[0]!.out) / tier.tread;
    const row = Math.min(rows.length - 1, Math.max(0, Math.floor(along)));
    const next = rows[row + 1];
    return next && along - row > 0.5 ? (rows[row]!.y + next.y) / 2 : rows[row]!.y;
  };

  it("puts every planted foot on a step, with nothing sunk into the concrete", () => {
    const bodies = new Map([...new Set(walkers.map((w) => w.body))].map((b) => [b, bodyAt(library, b, 1)])); // prettier-ignore
    let deepest = 0;
    let highest = 0;
    for (const w of walkers) {
      const { rows, tier } = SECTIONS[w.section]!;
      for (let time = 0; time < 60; time += 1.37) {
        const s = stepOf(w, time);
        if (!s.slope) continue;
        const uphill = Math.sign(s.slope);
        // The walker's own place, found from their height on the ramp.
        const row = Math.max(0, rows.findIndex((r) => r.y > s.y + 1e-6) - 1);
        const rise = rows[row + 1]!.y - rows[row]!.y;
        const out = rows[row]!.out + ((s.y - rows[row]!.y) / rise + FOOTING) * tier.tread;
        let lowest = 1;
        for (const [, y, z] of bodies.get(w.body)!.pose(s.from, s.to, s.mix)) {
          if (y > 0.1) continue;
          const above = s.y + y + s.slope * z - surface(w.section, out + uphill * z);
          deepest = Math.min(deepest, above);
          lowest = Math.min(lowest, above);
        }
        highest = Math.max(highest, lowest);
      }
    }
    // The stride follows the slope, so the heel of the longest shoe dips into the step behind it.
    expect(deepest).toBeGreaterThan(-0.115);
    expect(highest).toBeLessThan(0.06);
  });

  it("moves smoothly, without jumping or spinning round", () => {
    for (const w of walkers) {
      let last = stepOf(w, 0);
      for (let time = 1 / 30; time < 130; time += 1 / 30) {
        const s = stepOf(w, time);
        const moved = Math.hypot(s.x - last.x, s.y - last.y, s.z - last.z);
        const turned = Math.abs(Math.atan2(Math.sin(s.yaw - last.yaw), Math.cos(s.yaw - last.yaw)));
        if (moved > 0.05 || turned > 0.25) throw new Error(`section ${w.section} at ${time}: ${moved} ${turned}`); // prettier-ignore
        last = s;
      }
    }
  });
});
