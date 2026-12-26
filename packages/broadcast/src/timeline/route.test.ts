import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { distance } from "@blipit/scene3d/field/geometry";
import { easeLegs, sampleMotion } from "@blipit/scene3d/motion";
import { hipDrop } from "@blipit/scene3d/motion/frame";
import { sampleActor } from "@blipit/scene3d/timeline/sampling";
import { describe, expect, it } from "vitest";

import { ActorDraft } from "./actorDraft";
import { travel } from "./route";

const DEG = Math.PI / 180;

describe("a way round corners", () => {
  // Corners with too little room between them for a whole curve at each.
  const ways: GroundPoint[][] = [
    [[0, 0], [-4.1, -3.3], [-6, -5.3], [-3.5, -9.1]],
    [[0, 0], [-1.2, -6.3], [-1.3, -10.3], [5.1, -12.3]],
    [[0, 0], [6.8, -6.9], [-0.3, -11], [-6.2, -12.5]],
  ]; // prettier-ignore

  it.each(ways)("never doubles back on itself, %#", (...way) => {
    const { keys } = travel(way, { t0: 0, t1: 4 })!;
    for (let i = 2; i < keys.length; i += 1) {
      const [a, b, c] = [keys[i - 2].at, keys[i - 1].at, keys[i].at];
      const ahead = (b[0] - a[0]) * (c[0] - b[0]) + (b[1] - a[1]) * (c[1] - b[1]);
      const long = distance(a, b) * distance(b, c);
      if (long > 1e-4) expect(ahead / long).toBeGreaterThan(-0.75);
    }
  });

  it("gathers speed and slows down in steps too small to see", () => {
    const { keys } = travel([[0, 0], [0, -20]], { t0: 0, t1: 4 })!; // prettier-ignore
    const speeds = keys
      .slice(1)
      .map((key, i) => distance(key.at, keys[i].at) / (key.t - keys[i].t));
    speeds.slice(1).forEach((v, i) => expect(Math.abs(v - speeds[i])).toBeLessThan(0.5));
  });
});

it("legs ease round a turn by degrees, whatever way hips and feet are apart", () => {
  const run = sampleMotion("run", 0.1, { side: "R", speed: 6, travelled: 0.6 });
  let last: number | null = null;
  for (let twist = -60; twist <= 60; twist += 0.5) {
    // One foot is flat behind and the other flat ahead, pulling the hips opposite ways.
    const { pelvisRot, footL } = easeLegs({
      ...run,
      footL: [0.1, 0.08, 0.1],
      footR: [-0.1, 0.08, -0.1],
      footRotL: [(70 + twist) * DEG, 0],
      footRotR: [(-70 + twist) * DEG, 0],
    });
    expect(footL.every(Number.isFinite)).toBe(true);
    if (last !== null) expect(Math.abs(pelvisRot[0] - last)).toBeLessThan(2 * DEG);
    last = pelvisRot[0];
  }
});

it("hips begin to come down before a leg is straight, and never at once", () => {
  const standing = sampleMotion("stand", 0, { side: "R" });
  const [x, y, z] = standing.pelvis;
  const body = { ...standing, pelvis: [x, y - 0.12, z] as const };
  const drops = (early: number): number[] =>
    Array.from({ length: 60 }, (_, i) =>
      hipDrop(body, { ball: [0.1, 0, -0.2 - i * 0.01], yaw: 0, pitch: 0 }, { side: "l", early }),
    );
  const [plain, gentle] = [drops(0), drops(0.07)];
  expect(gentle[0]).toBe(0);
  // Under way when the leg goes straight, and no lower than it has to be once it has.
  expect(gentle[plain.findIndex((drop) => drop > 0) - 1]).toBeGreaterThan(0.01);
  gentle.forEach((drop, i) => {
    expect(drop).toBeGreaterThanOrEqual(plain[i]);
    if (plain[i] > 0.07) expect(drop).toBeCloseTo(plain[i], 9);
  });
  const starts = gentle.find((drop) => drop > 0)!;
  expect(starts).toBeLessThan(0.002);
});

it("two runs that begin within a moment of each other can be filmed", () => {
  const draft = new ActorDraft(
    {
      role: "CF",
      team: 0,
      playerId: null,
      side: "R",
      at: [0, -90],
      yaw: 0,
      equipment: { glove: "field", head: "cap" },
      idle: "stand",
    },
    { height: 1, heavy: 0, lean: 0, power: 0 },
  );
  draft.go({ t0: 1, t1: 4, via: [[8, -90]] });
  draft.go({ t0: 1.1, t1: 4, via: [[-14, -80]] });
  for (let t = 0.9; t < 4; t += 0.02)
    expect(sampleActor(draft.track, t).pose.pelvis.every(Number.isFinite)).toBe(true);
});
