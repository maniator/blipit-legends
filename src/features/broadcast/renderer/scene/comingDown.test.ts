import { comingDown, outOfSight } from "@blipit/scene3d/renderer/scene/comingDown";
import type { BallSegment } from "@blipit/scene3d/timeline/types";
import { filmGame } from "@feat/broadcast/regressions/games.testHelper";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { describe, expect, it } from "vitest";

const flight = { t0: 1, t1: 4, kind: "flight", from: [0, 1, 0], to: [40, 3, -12], accel: [0, -9.8, 0] } as unknown as BallSegment; // prettier-ignore
const dead: BallSegment = { t0: 4, t1: 4.1, kind: "dead", at: [40, 3, -12] };
type Ball = Pick<PlayScript, "ball" | "revealAt">;

describe("a ball coming down out of play", () => {
  it("counts down to where it lands, and to nothing else", () => {
    const gone: Ball = { revealAt: 1.5, ball: [flight, dead] };
    expect(comingDown(gone, 0.5)).toBeNull();
    expect(comingDown(gone, 2)).toEqual({ at: [40, 3, -12], seconds: 2 });
    expect(comingDown(gone, 4.05)).toBeNull();
    const caught: Ball = {
      revealAt: 1.5,
      ball: [flight, { t0: 4, t1: 9, kind: "held", by: "LF", hand: "glove" }],
    };
    expect(comingDown(caught, 2)).toBeNull();
  });

  it("is gone from view once it is among the fans, but not on the grass", () => {
    expect(outOfSight({ ball: [flight, dead] }, 3.9)).toBe(false);
    expect(outOfSight({ ball: [flight, dead] }, 30)).toBe(true);
    expect(outOfSight({ ball: [flight, { ...dead, at: [18, 0.04, -5] }] }, 30)).toBe(false);
  });

  it("gives fans no hint of a home run before everyone may know, in whole games", () => {
    let homers = 0;
    let fouls = 0;
    for (const seed of [11, 212, 286])
      for (const script of filmGame(seed)) {
        const { event, revealAt, duration } = script;
        let first = Infinity;
        for (let t = 0; t < duration && first === Infinity; t += 0.05)
          if (comingDown(script, t)) first = t;
        if (first === Infinity) continue;
        expect(first).toBeGreaterThanOrEqual(revealAt);
        if (event.kind === "pitch" && event.result === "homerun") homers++;
        else fouls++;
      }
    expect(homers).toBeGreaterThan(0);
    expect(fouls).toBeGreaterThan(0);
  }, 300_000);
});
