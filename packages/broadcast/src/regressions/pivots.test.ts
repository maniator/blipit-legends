import type { Vec3 } from "@blipit/scene3d/field/geometry";
import { solePoint } from "@blipit/scene3d/motion/reach";
import { getMotionInfo, sampleMotion } from "@blipit/scene3d/motion/sample";
import type { MotionParams } from "@blipit/scene3d/motion/types";
import { expect, it } from "vitest";

import { distance } from "./games.testHelper";

const FRAME = 1 / 60;
const TURNS = [-105, -75, -45, 0, 45, 75, 105];

// Games hold only a few double plays, nearly all of them right-handed and fed by the shortstop.
it.each(["R", "L"] as const)("steps round every double-play turn, throwing %s", (side) => {
  const flicks = TURNS.flatMap((degrees) => {
    const params: MotionParams = { side, turn: (degrees * Math.PI) / 180 };
    const { duration } = getMotionInfo("field_pivot", params);
    return (["l", "r"] as const).flatMap((foot) => {
      let last: Vec3 = solePoint(sampleMotion("field_pivot", 0, params), foot);
      let most = 0;
      for (let t = FRAME; t < duration; t += FRAME) {
        const now = solePoint(sampleMotion("field_pivot", t, params), foot);
        most = Math.max(most, distance(now, last) / FRAME);
        last = now;
      }
      return most > 11 ? [{ degrees, foot, most }] : [];
    });
  });
  expect(flicks).toEqual([]);
});
