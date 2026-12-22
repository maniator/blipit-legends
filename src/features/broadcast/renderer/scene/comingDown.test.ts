import type { BallSegment, PlayScript } from "@feat/broadcast/timeline/types";
import { describe, expect, it } from "vitest";

import { comingDown } from "./comingDown";

const flight = { t0: 1, t1: 4, kind: "flight", from: [0, 1, 0], to: [40, 3, -12], accel: [0, -9.8, 0] } as unknown as BallSegment; // prettier-ignore

describe("comingDown", () => {
  it("counts down to where a ball leaves play, and to nothing else", () => {
    const gone: Pick<PlayScript, "ball"> = {
      ball: [flight, { t0: 4, t1: 4.1, kind: "dead", at: [40, 3, -12] }],
    };
    expect(comingDown(gone, 0.5)).toBeNull();
    expect(comingDown(gone, 2)).toEqual({ at: [40, 3, -12], seconds: 2 });
    expect(comingDown(gone, 4.05)).toBeNull();
    const caught: Pick<PlayScript, "ball"> = {
      ball: [flight, { t0: 4, t1: 9, kind: "held", by: "LF", hand: "glove" }],
    };
    expect(comingDown(caught, 2)).toBeNull();
  });
});
