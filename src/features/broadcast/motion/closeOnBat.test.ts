import type { Vec3 } from "@feat/broadcast/field/geometry";
import { describe, expect, it } from "vitest";

import { batInFist, closeOnBat, placeBatArm } from "./closeOnBat";
import { getMotionInfo, sampleMotion } from "./sample";
import { GRIP, type Side } from "./skeleton";
import type { BodyPose } from "./types";
import { addScaled, dot, length, normalize, sub } from "./vec";

const distance = (a: Vec3, b: Vec3): number => length(sub(a, b));

const DEGREES = 180 / Math.PI;
const handOf = (pose: BodyPose, side: Side) =>
  side === "l"
    ? { wrist: pose.handL, dir: pose.handDirL, palm: pose.palmL }
    : { wrist: pose.handR, dir: pose.handDirR, palm: pose.palmR };
const gripOf = (pose: BodyPose, side: Side): Vec3 => {
  const { wrist, dir, palm } = handOf(pose, side);
  return addScaled(addScaled(wrist, normalize(dir), GRIP.along), normalize(palm), GRIP.out);
};
const leanOf = (dir: Vec3, bat: Vec3): number =>
  Math.asin(dot(normalize(dir), normalize(bat))) * DEGREES;

const SIDES = [
  ["R", "l"],
  ["L", "r"],
] as const;

describe.each(SIDES)("the hand that carries the bat of a %s-handed hitter", (hits, side) => {
  const { duration } = getMotionInfo("bat_walk");
  const moments = Array.from({ length: 24 }, (_, i) =>
    sampleMotion("bat_walk", (duration * i) / 24, { side: hits, style: (i % 5) / 5 }),
  );

  it("closes around the handle without moving the bat", () => {
    for (const pose of moments) {
      const closed = closeOnBat(pose, side);
      const { dir, palm } = handOf(closed, side);
      expect(closed.batDir).toEqual(pose.batDir);
      expect(distance(gripOf(closed, side), gripOf(pose, side))).toBeLessThan(1e-6);
      expect(Math.abs(leanOf(palm, closed.batDir!))).toBeLessThan(0.1);
      expect(leanOf(dir, closed.batDir!)).toBeGreaterThan(-20.1);
      expect(leanOf(dir, closed.batDir!)).toBeLessThan(30.1);
      // Closing it again changes nothing.
      expect(
        distance(handOf(closeOnBat(closed, side), side).wrist, handOf(closed, side).wrist),
      ).toBeLessThan(1e-6);
    }
  });

  it("has a bat lie across the palm of whoever runs or stands with one", () => {
    const run = sampleMotion("run", 0.2, { side: hits });
    for (const how of ["tucked", "hanging"] as const) {
      const placed = placeBatArm(run, side, how);
      const batDir = batInFist(placed, side, [0, -1, 0.2]);
      const pose = closeOnBat({ ...placed, batDir }, side);
      const { dir, palm } = handOf(pose, side);
      expect(Math.hypot(...batDir)).toBeCloseTo(1, 5);
      expect(Math.abs(leanOf(palm, batDir))).toBeLessThan(0.1);
      expect(Math.abs(leanOf(dir, batDir))).toBeLessThan(30.1);
      // It lay there already: only the palm had to turn a little.
      expect(distance(handOf(pose, side).wrist, handOf(placed, side).wrist)).toBeLessThan(0.01);
      // The other arm goes on with what it was doing.
      const other = side === "l" ? "handR" : "handL";
      expect(pose[other]).toEqual(run[other]);
    }
  });

  it("leaves a hand alone that has no bat", () => {
    const pose = sampleMotion("run", 0.2, { side: hits });
    expect(closeOnBat({ ...pose, batDir: null }, side)).toEqual({ ...pose, batDir: null });
  });
});
