import { BALL_RADIUS } from "@blipit/scene3d/field/geometry";
import { seamPoint } from "@blipit/scene3d/field/seam";
import type { Quat } from "@blipit/scene3d/motion/types";
import { conjugate, dot, multiply, rotate } from "@blipit/scene3d/motion/vec";
import { sampleBallTurn } from "@blipit/scene3d/timeline/ballTurn";
import { handTurn } from "@blipit/scene3d/timeline/sampling";
import type { BallSegment } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { beforeAll, describe, expect, it } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { filmGame, label } from "./games.testHelper";

let game: PlayScript[] = [];
beforeAll(() => {
  game = filmGame(42);
}, 300_000);

/** Radians between two ways of being turned. */
const between = (a: Quat, b: Quat): number =>
  2 * Math.acos(Math.min(1, Math.abs(multiply(conjugate(a), b)[3])));

const isPitch = (s: BallSegment): boolean => s.kind === "flight" && s.from[2] < -15 && s.to[2] > -2;

const turnAt = (script: PlayScript, t: number) => sampleBallTurn(script, script.ball, t);

/** The ball was a plain white circle; its seams have to show what it does. */
describe("the ball's spin", () => {
  it("never jumps when it is caught, thrown, hit or lands", async () => {
    const jumps: string[] = [];
    let seams = 0;
    for (const script of game.slice(0, 120)) {
      await takeTurn();
      for (const ball of [script.ball, ...script.spareBalls])
        for (const { t0, kind } of ball.slice(1)) {
          const [before, after] = [t0 - 1e-5, t0 + 1e-5].map((t) =>
            sampleBallTurn(script, ball, t),
          );
          seams++;
          if (between(before.turn, after.turn) > 0.02) jumps.push(label(script, kind, t0));
        }
    }
    expect(seams).toBeGreaterThan(500);
    expect(jumps).toEqual([]);
  }, 300_000);

  it("is backward on a fastball and forward on a curveball, at real speeds", () => {
    const seen = { fastball: 0, curveball: 0 };
    for (const script of game) {
      const { event } = script;
      const kind = event.kind === "pitch" ? event.pitchType : null;
      if (kind !== "fastball" && kind !== "curveball") continue;
      const pitch = script.ball.find(isPitch);
      if (!pitch) continue;
      const [a, b] = [pitch.t0 + 0.1, pitch.t0 + 0.101].map((t) => turnAt(script, t));
      const step = multiply(b.turn, conjugate(a.turn));
      // The front of the ball, which faces the batter, comes up with backspin.
      const rises = rotate(step, [0, 0, 1])[1];
      seen[kind]++;
      expect(Math.sign(rises), label(script, kind, pitch.t0)).toBe(kind === "fastball" ? 1 : -1);
      const perMinute = (a.spin / (2 * Math.PI)) * 60;
      expect(perMinute).toBeGreaterThan(1500);
      expect(perMinute).toBeLessThan(2800);
    }
    expect(seen.fastball).toBeGreaterThan(20);
    expect(seen.curveball).toBeGreaterThan(5);
  });

  it("rolls along the ground as far as it goes", () => {
    const ball: BallSegment[] = [
      { t0: 0, t1: 2, kind: "roll", from: [0, BALL_RADIUS, 0], to: [0, BALL_RADIUS, 4] },
      { t0: 2, t1: 9, kind: "dead", at: [0, BALL_RADIUS, 4] },
    ];
    const script = { ...game[0], ball };
    const [a, b] = [0.5, 0.501].map((t) => turnAt(script, t));
    // Over the top it moves the way the ball goes, here toward +z.
    expect(rotate(multiply(b.turn, conjugate(a.turn)), [0, 1, 0])[2]).toBeGreaterThan(0);
    expect(a.spin * BALL_RADIUS).toBeCloseTo(3, 1);
    expect(turnAt(script, 5).spin).toBe(0);
    expect(between(turnAt(script, 2).turn, turnAt(script, 8).turn)).toBeCloseTo(0, 5);
  });

  it("stays put in the hand or glove of whoever holds it", () => {
    let held = 0;
    for (const script of game.slice(0, 15))
      for (const seg of script.ball) {
        if (seg.kind !== "held" || seg.t1 - seg.t0 < 0.4) continue;
        const holder = script.actors.find(({ role }) => role === seg.by);
        if (!holder) continue;
        // A moment after it changed hands, until it leaves this one.
        const [first, ...rest] = [0.1, 0.4, 0.7, 0.99].map((k) => {
          const t = seg.t0 + 0.08 + (Math.min(seg.t1, script.duration) - seg.t0 - 0.08) * k;
          return multiply(conjugate(handTurn(holder, t, seg.hand)), turnAt(script, t).turn);
        });
        for (const later of rest)
          expect(between(first, later), label(script, seg.hand, seg.t0)).toBeLessThan(1e-3);
        held++;
      }
    expect(held).toBeGreaterThan(20);
  });

  it("shows four seams a turn on nearly every fastball", () => {
    const seams = Array.from({ length: 720 }, (_, i) => seamPoint(i / 720));
    let [fastballs, four] = [0, 0];
    for (const script of game) {
      if (script.event.kind !== "pitch" || script.event.pitchType !== "fastball") continue;
      const pitch = script.ball.find(isPitch);
      if (!pitch) continue;
      const { turn, axis } = turnAt(script, pitch.t0 + 0.05);
      const side = seams.map((p) => dot(rotate(turn, p), axis!) > 0);
      fastballs++;
      if (side.filter((over, i) => over !== side[(i + 719) % 720]).length === 4) four++;
    }
    expect(fastballs).toBeGreaterThan(20);
    expect(four / fastballs).toBeGreaterThan(0.9);
  });
});
