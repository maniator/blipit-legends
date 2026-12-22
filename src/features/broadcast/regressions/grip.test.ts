import { getMotionInfo } from "@blipit/scene3d/motion";
import type { MotionName } from "@blipit/scene3d/motion/types";
import { gameBallShows, handPoint, sampleActor } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { beforeAll, expect, it } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { distance, filmGame, isShown, label, segmentAt } from "./games.testHelper";

let game: PlayScript[] = [];
beforeAll(() => {
  game = filmGame(42);
}, 600_000);

const FIELDERS = new Set(["P", "C", "1B", "2B", "3B", "SS", "LF", "CF", "RF"]);
const fieldersIn = ({ actors }: PlayScript): ActorTrack[] =>
  actors.filter(({ role }) => FIELDERS.has(role));

/** Hands that close on something else than a ball, or on nothing for a good reason. */
const CLOSES_FOR: ReadonlySet<MotionName> = new Set([
  "catcher_signs",
  "field_punch",
  "field_outs",
  "idle_cap",
  "pitch_rosin",
  "celebrate",
] satisfies MotionName[]);
/** A fist takes this long to open once its movement has given way to the next. */
const BLENDS = 0.4;
/** The curl of a hand that runs; a hand round a ball is at 0.7. */
const RELAXED = 0.56;
/** Hands this close together are one in the other: the hand is at the ball in the glove. */
const TOGETHER = 0.2;

const throwingGrip = (track: ActorTrack, t: number): number => {
  const { pose } = sampleActor(track, t);
  return track.throws === "R" ? pose.gripR : pose.gripL;
};

/** Reported: the pitcher is holding a ball, but the ball is invisible. */
it("a hand closes on a ball only when the ball is in it", async () => {
  const empty: string[] = [];
  const loose: string[] = [];
  for (const script of game) {
    await takeTurn();
    const spares = script.spareBalls.flat();
    for (const track of fieldersIn(script)) {
      const has = (from: number, to: number) =>
        // A ball that is not drawn is not in anyone's hand.
        (gameBallShows(script, from) ? [...script.ball, ...spares] : spares).some(
          (s) =>
            s.kind === "held" &&
            s.by === track.role &&
            s.hand === "throwing" &&
            s.t0 <= to &&
            s.t1 >= from,
        );
      for (let t = 0; t < script.duration; t += 0.2) {
        if (!isShown(track, t)) continue;
        const grip = throwingGrip(track, t);
        const { motion } = segmentAt(track, t);
        if (has(t, t)) {
          if (grip < 0.65) loose.push(label(script, `${track.role} ${motion}`, t));
          continue;
        }
        if (grip <= RELAXED || has(t - 0.15, t + 0.15)) continue;
        if ([t, t - BLENDS].some((at) => CLOSES_FOR.has(segmentAt(track, at).motion))) continue;
        if (distance(handPoint(track, t, "glove"), handPoint(track, t, "throwing")) < TOGETHER)
          continue;
        empty.push(label(script, `${track.role} ${motion}`, t));
      }
    }
  }
  expect(empty.length, empty.join()).toBe(0);
  expect(loose.length, loose.join()).toBe(0);
}, 600_000);

/** Six times in this game the pitcher rubbed up a ball that somebody else was holding. */
it("the pitcher rubs up the ball itself, taken out of the glove and put back", () => {
  let rubs = 0;
  for (const script of game)
    for (const track of fieldersIn(script))
      for (const { motion, t0, offset } of track.segments) {
        if (motion !== "pitch_rub") continue;
        rubs++;
        const { touch = 0, release = 0 } = getMotionInfo(motion).markers;
        const [from, to] = [t0 - offset + touch, t0 - offset + release];
        const seen = gameBallShows(script, from) ? script.ball : script.spareBalls.flat();
        const out = seen.find((s) => s.kind === "held" && Math.abs(s.t0 - from) < 1e-6);
        expect(out, label(script, "rub", t0)).toMatchObject({ by: "P", hand: "throwing", t1: to });
        // It changes hands where they meet, not through the air.
        for (const t of [from, to])
          expect(
            distance(handPoint(track, t, "glove"), handPoint(track, t, "throwing")),
            label(script, "hands", t),
          ).toBeLessThan(0.15);
      }
  expect(rubs).toBeGreaterThan(20);
});
