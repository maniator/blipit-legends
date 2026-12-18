import { expect, it } from "vitest";

import { animationPose } from "./poses";

it("releases the same standing handshake into three distinct planted reactions", () => {
  const standing = animationPose("celebrate", 0, "runner");
  const shapes = new Set<string>();
  for (const greeting of ["wave", "pump", "nod"] as const) {
    const at = (p: number) => animationPose("celebrate", p, "runner", 1, greeting);
    for (const idle of [at(0), at(1)])
      for (const key of Object.keys(standing)) {
        standing[key].forEach((v, i) => expect(idle[key][i]).toBeCloseTo(v));
      }
    shapes.add(JSON.stringify(at(0.48).rightForearm));
    for (let i = 1; i <= 60; i++) {
      const pose = at(i / 60);
      expect(pose.hips).toBeUndefined();
      expect(pose.leftFoot).toBeUndefined();
      expect(pose.rightFoot).toBeUndefined();
      expect(pose.leftUpperArm).toEqual(standing.leftUpperArm);
    }
  }
  expect(shapes.size).toBe(3);
});
