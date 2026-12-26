import { describe, expect, it } from "vitest";

import { type IdleKind, planIdle } from "./idlePlan";
import { getMotionExit, getMotionInfo, sampleMotion } from "./sample";
import { distance, momentOf } from "./testProbe";
import type { BoneName } from "./types";

const KINDS: IdleKind[] = [
  "pitcher",
  "catcher",
  "batter",
  "infielder",
  "outfielder",
  "umpire_plate",
  "umpire_base",
  "runner",
  "on_deck",
];
const SEEDS = ["ana", "bo", "cy", "dee", "eli", "flo"];

describe.each(KINDS)("planIdle for a %s", (kind) => {
  const plans = SEEDS.map((seed) => planIdle(kind, seed, 12, 72));

  it("fills the wait without gaps, on the spot", () => {
    for (const plan of plans) {
      expect(plan[0].t0).toBe(12);
      expect(plan[plan.length - 1].t1).toBe(72);
      plan.forEach((entry, i) => {
        if (i > 0) expect(entry.t0).toBe(plan[i - 1].t1);
        const exit = getMotionExit(entry.motion, { side: "R", style: entry.style });
        expect(Math.hypot(exit.x, exit.z)).toBeLessThan(0.01);
        const { duration, loop } = getMotionInfo(entry.motion, { style: entry.style });
        if (!loop) expect(entry.t1 - entry.t0).toBeCloseTo(duration, 6);
      });
    }
  });

  it("hands each movement over to the next in the same pose", () => {
    for (const plan of plans) {
      for (let i = 1; i < plan.length; i += 1) {
        const [a, b] = [plan[i - 1], plan[i]];
        const end = momentOf(a.motion, a.t1 - a.t0 - 1e-6, { side: "R", style: a.style }).joints;
        const start = momentOf(b.motion, 0, { side: "R", style: b.style }).joints;
        const gaps = (Object.keys(end) as BoneName[]).map((k) => distance(end[k], start[k]));
        expect(Math.max(...gaps), `${a.motion} to ${b.motion}`).toBeLessThan(0.07);
      }
    }
  });

  it("repeats itself for the same person and differs between people", () => {
    expect(planIdle(kind, "ana", 12, 72)).toEqual(plans[0]);
    const signatures = plans.map((plan) => plan.map((e) => `${e.motion}${e.t0}`).join());
    expect(new Set(signatures).size).toBe(SEEDS.length);
  });
});

it("never takes the bat out of a waiting batter's hands", () => {
  for (const kind of ["batter", "on_deck"] as const) {
    for (const { motion, style, t0, t1 } of SEEDS.flatMap((s) => planIdle(kind, s, 0, 60))) {
      for (let t = 0; t < t1 - t0; t += 0.1) {
        expect(sampleMotion(motion, t, { side: "R", style }).batDir).not.toBeNull();
      }
    }
  }
});

it("copes with waits too short for anything", () => {
  expect(planIdle("pitcher", "ana", 5, 5)).toEqual([]);
  expect(planIdle("pitcher", "ana", 5, 5.1)).toEqual([
    expect.objectContaining({ motion: "stand", t0: 5, t1: 5.1 }),
  ]);
});

it("saves a tired pitcher's breather for when the camera is on him", () => {
  let caught = 0;
  for (let i = 0; i < 40; i++) {
    const plan = planIdle("pitcher", `tired ${i}`, 0, 24, { worn: 1, seenAt: [14] });
    const spent = plan.filter(({ motion }) => motion === "pitch_spent");
    // Nothing that starts before he is seen may be over by then.
    for (const { t1 } of spent) expect(t1).toBeGreaterThanOrEqual(14);
    caught += Number(spent.length > 0);
  }
  expect(caught).toBeGreaterThan(10);
});
