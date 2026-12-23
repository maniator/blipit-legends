import { groundHeight } from "@blipit/scene3d/field/ground";
import { flightVelocity } from "@blipit/scene3d/timeline/ballistics";
import type { BallSegment, PlayScript } from "@blipit/scene3d/timeline/types";
import { expect, it } from "vitest";

import { filmGame } from "./games.testHelper";

/**
 * "Make sure that the ball properly arcs with proper gravity, as if it's a real ball. Same for when
 * it's hit, when it's caught, when it's thrown from base to base."
 */

type Flight = Extract<BallSegment, { kind: "flight" }>;

const games = [42, 7].map((seed) => ({ seed, scripts: filmGame(seed) }));
/** Is a flight down at its end, also on the mound? */
const landed = ({ to: [x, y, z] }: Flight): boolean => y - groundHeight(x, z) < 0.12;
const flat = ([x, , z]: readonly number[]): number => Math.hypot(x, z);

/** Every place where one flight goes straight over into the next. */
const joints = function* () {
  for (const { seed, scripts } of games)
    for (const script of scripts)
      for (const ball of [script.ball, ...script.spareBalls])
        for (const [i, seg] of ball.entries()) {
          const next = ball[i + 1];
          if (seg.kind !== "flight" || !next || next.kind === "held" || next.kind === "dead")
            continue;
          const label = `seed ${seed}, play ${script.event.seq}, ${seg.t1.toFixed(2)} s`;
          yield { script, seg, next, label };
        }
};

/** Off the bat, or off somebody it hit. */
const atThePlate = ({ to: [x, , z] }: Flight): boolean => Math.hypot(x, z) < 2;
/** In the stands or over the wall somebody's hands or a seat stop it. */
const inTheSeats = (script: PlayScript, { to: [x, y, z] }: Flight): boolean =>
  y > 1.9 && (flat([x, y, z]) > 90 || Math.abs(x) > -z || script.event.kind !== "pitch");

it("never turns the ball in mid-air", () => {
  const turns: string[] = [];
  for (const { script, seg, next, label } of joints()) {
    if (next.kind !== "flight" || landed(seg)) continue;
    if (atThePlate(seg) || inTheSeats(script, seg)) continue;
    const [before, after] = [flightVelocity(seg, seg.t1), flightVelocity(next, next.t0)];
    if (Math.hypot(...before.map((v, i) => v - after[i])) > 1) turns.push(label);
  }
  expect(turns).toEqual([]);
});

it("never speeds the ball up when it bounces", () => {
  const faster: string[] = [];
  let bounced = 0;
  for (const { seg, next, label } of joints()) {
    if (next.kind !== "flight" || !landed(seg) || atThePlate(seg)) continue;
    bounced++;
    const [before, after] = [flightVelocity(seg, seg.t1), flightVelocity(next, next.t0)];
    if (flat(after) > flat(before) * 1.03 + 0.2) faster.push(label);
    // The last one is short, up into the glove, off whatever bit of ground is there.
    if (after[1] > 3 && after[1] > -before[1] * 0.6) faster.push(`${label}, up`);
  }
  expect(bounced).toBeGreaterThan(100);
  expect(faster).toEqual([]);
});

it("lets the air take 6 to 11 in 100 of a pitch's speed by the time it is at the plate", () => {
  const lost = games.flatMap(({ scripts }) =>
    scripts.flatMap(({ ball }) => {
      const pitch = ball.find(
        (seg): seg is Flight =>
          seg.kind === "flight" && seg.from[2] < -15 && Math.abs(seg.from[0]) < 2 && seg.to[2] > -1,
      );
      if (!pitch) return [];
      const [at, late] = [pitch.t0, pitch.t1].map((t) => Math.hypot(...flightVelocity(pitch, t)));
      return at > 28 ? [1 - late / at] : [];
    }),
  );
  expect(lost.length).toBeGreaterThan(200);
  expect(Math.min(...lost)).toBeGreaterThan(0.06);
  expect(Math.max(...lost)).toBeLessThan(0.11);
});

it("is held for the pitch that comes, and turns the way that pitch does", () => {
  const seen = new Set<string>();
  for (const { scripts } of games)
    for (const { event, ball } of scripts) {
      if (event.kind !== "pitch" || !event.pitchType) continue;
      const held = ball.findIndex((seg) => seg.kind === "held" && seg.grip);
      const [hand, pitch] = [ball[held], ball[held + 1]];
      if (hand?.kind !== "held" || pitch?.kind !== "flight") continue;
      expect(hand.grip).toBe(event.pitchType);
      seen.add(event.pitchType);
      // Between 1,300 and 2,800 turns a minute.
      expect(pitch.spin!.rate).toBeGreaterThan(21);
      expect(pitch.spin!.rate).toBeLessThan(47);
      // A slider turns like a bullet, a fastball backward.
      const along = Math.abs(pitch.spin!.along);
      if (event.pitchType === "slider") expect(along).toBeGreaterThan(0.85);
      if (event.pitchType === "fastball") expect(along).toBeLessThan(0.4);
    }
  expect([...seen].sort()).toEqual(["changeup", "curveball", "fastball", "slider"]);
});
