import { boneOffset, REST_SKELETON } from "@blipit/scene3d/motion/skeleton";
import { solvePose } from "@blipit/scene3d/motion/solver";
import type { BodyPose } from "@blipit/scene3d/motion/types";
import { sampleActor, sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { beforeAll, expect, it } from "vitest";

import { filmGame, jointsOf, label } from "./games.testHelper";

let game: PlayScript[] = [];
beforeAll(() => {
  game = filmGame(42);
}, 300_000);

/**
 * A forearm turns about 90 degrees by itself and the shoulder adds to it, as in the bottom hand of
 * a hitter. From about 150 the skin in the middle of it folds like a joint.
 */
const MOST = 135;
/** Degrees a frame. It went from one side right round to the other in one. */
const JERK = 40;
const DEG = Math.PI / 180;
const FRAME = 1 / 60;
const SIDES = ["l", "r"] as const;
type Side = (typeof SIDES)[number];

/** Degrees a hand is turned about its forearm, -180 to 180. */
const wrung = (pose: BodyPose, side: Side): number => {
  const [x, y, z, w] = solvePose(pose, REST_SKELETON).rotations[`hand_${side}`];
  const [ax, ay, az] = boneOffset(REST_SKELETON, `hand_${side}`);
  const about = (x * ax + y * ay + z * az) / Math.hypot(ax, ay, az);
  const turn = (2 * Math.atan2(about, w)) / DEG;
  return turn - 360 * Math.round(turn / 360);
};

/** Degrees an elbow is bent, 0 for a straight arm. */
const elbow = (pose: BodyPose, side: Side): number => {
  const joints = jointsOf(pose);
  const [shoulder, bend, wrist] = [
    joints[`upperarm_${side}`],
    joints[`lowerarm_${side}`],
    joints[`hand_${side}`],
  ];
  const upper = bend.map((v, i) => v - shoulder[i]);
  const lower = wrist.map((v, i) => v - bend[i]);
  const along = upper.reduce((sum, v, i) => sum + v * lower[i], 0);
  return Math.acos(along / Math.hypot(...upper) / Math.hypot(...lower)) / DEG;
};

const runnersOf = ({ actors }: PlayScript): ActorTrack[] =>
  actors.filter(({ role }) => /^(batter|runner_)/.test(role));

/** Reported: "When the batter throws the bat and then runs, somehow his arm gains a second elbow" */
it("lets go of the bat without wringing the forearm", () => {
  const problems: string[] = [];
  let drops = 0;
  for (const script of game) {
    const batter = script.actors.find(({ role }) => role === "batter");
    const drop = batter?.segments.find(({ motion }) => motion === "bat_drop_run");
    if (!batter || !drop) continue;
    drops++;
    for (const side of SIDES) {
      let before = wrung(sampleActor(batter, drop.t0).pose, side);
      let [most, jerk] = [0, 0];
      for (let t = drop.t0; t < drop.t0 + 1.5; t += FRAME) {
        const now = wrung(sampleActor(batter, t).pose, side);
        most = Math.max(most, Math.abs(now));
        jerk = Math.max(jerk, Math.abs(now - before));
        before = now;
      }
      if (most > MOST || jerk > JERK)
        problems.push(
          `${label(script, `batter ${side}`, drop.t0)}: ${most.toFixed(0)}°, ${jerk.toFixed(0)}° in a frame`,
        );
    }
  }
  expect(drops).toBeGreaterThan(20);
  expect(problems.slice(0, 10)).toEqual([]);
}, 300_000);

/** Found on the way: at full speed the arms were flung straight as they passed the hips. */
it("runs with bent arms, however fast", () => {
  const problems: string[] = [];
  let fast = 0;
  for (const script of game)
    for (const track of runnersOf(script))
      for (const { motion, t0, t1 } of track.segments) {
        if (motion !== "run") continue;
        for (let t = t0 + 0.4; t < Math.min(t1, script.duration) - 0.4; t += FRAME * 2) {
          if (sampleRoot(track, t).speed < 6.5) continue;
          fast++;
          const { pose } = sampleActor(track, t);
          for (const side of SIDES) {
            const bent = elbow(pose, side);
            if (bent < 45)
              problems.push(`${label(script, `${track.role} ${side}`, t)}: ${bent.toFixed(0)}°`);
          }
        }
      }
  expect(fast).toBeGreaterThan(500);
  expect(problems.slice(0, 10)).toEqual([]);
}, 300_000);

const STARTS = /^(runner_break|runner_tag_break|bat_drop_run|bat_bunt_run)$/;
/**
 * Naftali, 2026-12-23: "the arms look absolutely terrible. I'm not sure why the elbows are going all
 * the way up to the top of the shoulders." They swung back level with them. A big leaguer on film
 * keeps them about half an upper arm lower.
 */
it("keeps the elbows of everybody who runs well below the shoulders", () => {
  const problems: string[] = [];
  let checked = 0;
  for (const script of game)
    for (const track of script.actors)
      for (const { motion, t0, t1 } of track.segments) {
        if (!/^(run|jog)$/.test(motion) && !STARTS.test(motion)) continue;
        // The bat has to leave the hands first.
        const from = t0 + (motion.startsWith("bat_") ? 0.5 : 0);
        for (let t = from; t < Math.min(t1, script.duration); t += FRAME * 3) {
          if (sampleRoot(track, t).speed < 3) continue;
          // An arm that goes up for a high five is another matter.
          if (track.reaches.some((reach) => Math.abs(reach.t - t) < 1)) continue;
          checked++;
          const joints = jointsOf(sampleActor(track, t).pose);
          for (const side of SIDES) {
            const below = joints[`upperarm_${side}`][1] - joints[`lowerarm_${side}`][1];
            if (below < 0.08)
              problems.push(
                `${label(script, `${track.role} ${side}`, t)} ${motion}: ${(below * 100).toFixed(0)} cm`,
              );
          }
        }
      }
  expect(checked).toBeGreaterThan(5000);
  expect(problems.length, problems.slice(0, 40).join("\n")).toBe(0);
}, 300_000);
