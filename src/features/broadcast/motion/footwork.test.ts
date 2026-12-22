import { describe, expect, it } from "vitest";

import { applyFootwork, footworkSeconds, needsSteps } from "./footwork";
import { blendPoses } from "./pose";
import { solePoint } from "./reach";
import { sampleMotion } from "./sample";
import type { MotionName } from "./types";
import { axisAngle, rotate } from "./vec";

const DEG = Math.PI / 180;
const wrap = (a: number): number => Math.atan2(Math.sin(a), Math.cos(a));

describe("turning on the spot", () => {
  const cases: [number, MotionName, MotionName][] = [
    [45, "stand", "stand"],
    [-45, "stand", "stand"],
    [90, "stand", "field_ready"],
    [-120, "field_ready", "stand"],
    [180, "stand", "stand"],
    [0, "stand", "pitch_set"],
    [30, "stand", "pitch_set"],
    [0, "bat_rest", "bat_stance"],
    [-90, "bat_rest", "bat_rest"],
  ];
  it.each(cases)("by %s° from %s into %s, never spins a planted foot", (degrees, from, into) => {
    const params = { side: "R", style: 0.25 } as const;
    const [before, after] = [sampleMotion(from, 0, params), sampleMotion(into, 0, params)];
    const turn = degrees * DEG;
    expect(needsSteps(before, after, turn)).toBe(true);
    const down = { l: null, r: null } as Record<"l" | "r", { x: number; z: number; yaw: number } | null>; // prettier-ignore
    const lifted = { l: false, r: false };
    const count = Math.round(footworkSeconds(before, after, turn) * 120);
    for (let i = 0; i <= count; i += 1) {
      const progress = i / count;
      const turned = turn * progress;
      const body = blendPoses(before, after, progress);
      const pose = applyFootwork(body, { before, after, turn, turned, progress });
      let grounded = 0;
      for (const side of ["l", "r"] as const) {
        const sole = solePoint(pose, side);
        if (sole[1] > 0.004) {
          down[side] = null;
          lifted[side] = true;
          continue;
        }
        grounded += 1;
        const [x, , z] = rotate(axisAngle([0, 1, 0], turned), sole);
        const yaw = (side === "l" ? pose.footRotL : pose.footRotR)[0] + turned;
        const spot = (down[side] ??= { x, z, yaw });
        expect(Math.hypot(x - spot.x, z - spot.z)).toBeLessThan(0.02);
        expect(Math.abs(wrap(yaw - spot.yaw)) / DEG).toBeLessThan(3);
      }
      expect(grounded).toBeGreaterThan(0);
    }
    expect(lifted).toEqual({ l: true, r: true });
  });

  it("leaves a pose alone once the turn is over", () => {
    const pose = sampleMotion("stand", 0, { side: "R" });
    const work = { before: pose, after: pose, turn: 1, turned: 1, progress: 1 };
    expect(applyFootwork(pose, work)).toBe(pose);
    expect(needsSteps(pose, pose)).toBe(false);
  });
});
