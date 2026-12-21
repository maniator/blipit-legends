import { Triangle, Vector3 } from "three";
import { describe, expect, it, vi } from "vitest";

import { SECTIONS } from "../stands";
import { bodyAt, gap, PART, type Point, readLibrary } from "./posing.testHelper";
import { createWalkers, FOOTING, stepOf } from "./walkers";

vi.setConfig({ testTimeout: 60_000 });

const library = readLibrary();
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

/** Heads and hands swing away from the clothes by design, so only their inner ends are checked. */
const SWINGING = new Set([library.header.headBones[1], 9, 13]);
/** How far around a point to look for clothes, by level of detail, and how close they must stay. */
const REACH = [0.04, 0.16];
const ALLOWED = [0.035, 0.04];
const corners = [new Vector3(), new Vector3(), new Vector3()] as const;
const face = new Triangle(...corners);
const from = new Vector3();
const nearest = new Vector3();
/** From a point to the surface of the clothes. */
const distance = (at: readonly Point[], k: number, faces: readonly number[][]): number =>
  faces.reduce((d, f) => {
    f.forEach((i, c) => corners[c]!.set(...at[i]!));
    face.closestPointToPoint(from.set(...at[k]!), nearest);
    return Math.min(d, from.distanceTo(nearest));
  }, Infinity);

describe("bodies stay in one piece", () => {
  it.each([0, 1])("keeps heads and hands on their bodies at level %i, in every pose", (level) => {
    const loose: string[] = [];
    library.bodies.forEach((b, i) => {
      const body = bodyAt(library, i, level);
      const of = (part: number) => body.part.flatMap((p, k) => (p === part ? [k] : []));
      const index = [...b.levels[level]!.index!.array];
      const suit = index.flatMap((_, t) =>
        t % 3 === 0 && body.part[index[t]!] === PART.suit ? [index.slice(t, t + 3)] : [],
      );
      // Where a hand or neck runs inside the clothes, each of its points must stay beside them.
      const inside = [PART.skin, PART.hand].flatMap((part) => {
        const near = of(part)
          .filter((k) => !SWINGING.has(body.bone[k]!))
          .map((k) => ({
            k,
            cloth: suit.filter((f) =>
              f.some((s) => gap(body.rest[k]!, body.rest[s]!) < REACH[level]!),
            ),
          }));
        const covered = near.filter(({ k, cloth }) => distance(body.rest, k, cloth) < 0.015);
        for (const side of [1, -1]) {
          const there = covered.filter(({ k }) => body.rest[k]![0] * side > 0);
          expect(there.length, `${b.name} part ${part} level ${level}`).toBeGreaterThan(0);
        }
        return covered;
      });
      const used = new Set(inside.flatMap(({ k, cloth }) => [k, ...cloth.flat()]));
      const check = (name: string, at: readonly Point[]) => {
        for (const { k, cloth } of inside) {
          const d = distance(at, k, cloth);
          if (d > ALLOWED[level]!)
            loose.push(`${d.toFixed(3)} ${b.name} ${name} part ${body.part[k]}`);
        }
      };
      for (const pose of POSES) check(pose, body.pose(pose, pose, 0, used));
      for (const [from, to] of BLENDS) check(`${from}/${to}`, body.pose(from, to, 0.5, used));
    });
    expect(loose.sort().reverse().slice(0, 12)).toEqual([]);
  });

  it.each([2, 3])("gives distant people hands that are part of their arms at level %i", (level) => {
    library.bodies.forEach((b, i) => {
      const g = b.levels[level]!;
      const body = bodyAt(library, i, level);
      const index = [...g.index!.array];
      for (const pose of ["stand", "stand_clap_shut", "arms_up", "sit"]) {
        const at = body.pose(pose);
        let longest = 0;
        for (let t = 0; t < index.length; t += 3) {
          const [x, y, z] = [index[t]!, index[t + 1]!, index[t + 2]!];
          if (body.part[x] !== PART.suit) continue;
          for (const [p, q] of [[x, y], [y, z], [z, x]] as const) // prettier-ignore
            longest = Math.max(longest, gap(at[p]!, at[q]!) - gap(body.rest[p]!, body.rest[q]!));
        }
        expect(longest, `${b.name} ${pose}`).toBeLessThan(0.3);
      }
      for (const side of [1, -1]) {
        const skin = body.along.filter((a, k) => a > 0.98 && body.part[k] === PART.suit && body.rest[k]![0] * side > 0.25 * b.stature); // prettier-ignore
        expect(skin.length, `${b.name} side ${side}`).toBeGreaterThan(0);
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
    expect(deepest).toBeGreaterThan(-0.1);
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
