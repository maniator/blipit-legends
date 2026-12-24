import type { MotionName } from "@blipit/scene3d/motion/types";
import { sampleActor, sampleRoot, toWorld } from "@blipit/scene3d/timeline/sampling";
import type { ActorSegment, ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { beforeAll, expect, it } from "vitest";

import { takeTurn } from "@test/helpers/takeTurn";

import { degreesBetween, distance, filmGame, jointsOf, label } from "./games.testHelper";

const STEP = 1 / 60;
const GROUNDERS = new Set<MotionName>(["field_ground", "field_backhand"]);

const jointsAt = (track: ActorTrack, t: number) => jointsOf(sampleActor(track, t).pose);

interface SideStep {
  where: string;
  /** Metres the left foot is to the left of the right one, at its least and most. */
  closest: number;
  widest: number;
}
interface Chase {
  where: string;
  /** Degrees between the way a runner faces and the way they are going, once turned. */
  astray: number;
}
interface Backhand {
  where: string;
  /** Metres of the bare hand above the hips, and of the lower knee above the ground. */
  bareHand: number;
  knee: number;
  /** Metres between the feet. */
  lunge: number;
}

const sideSteps: SideStep[] = [];
const chases: Chase[] = [];
const backhands: Backhand[] = [];
/** The fastest anyone's hips move on the way to a grounder, metres a second. */
const hipSpeeds: { where: string; speed: number }[] = [];

/** Metres pitchers go back for a ball on the way to throwing the batter out. */
const retreats: { where: string; back: number }[] = [];
/** The fastest a foot moves during a side step and just after it, metres a second. */
const footSpeeds: { where: string; speed: number }[] = [];

const footSpeed = (track: ActorTrack, from: number, until: number): number => {
  const feetAt = (t: number) => {
    const { root, scale, pose } = sampleActor(track, t);
    return [pose.footL, pose.footR].map((foot) => toWorld(root, scale, foot));
  };
  let fastest = 0;
  for (let t = from; t < until; t += STEP) {
    const [a, b] = [feetAt(t), feetAt(t + STEP)];
    a.forEach((foot, i) => {
      fastest = Math.max(fastest, distance(foot, b[i]) / STEP);
    });
  }
  return fastest;
};

const sideStep = (track: ActorTrack, { t0, t1 }: ActorSegment, where: string): SideStep => {
  let [closest, widest] = [Infinity, 0];
  for (let t = t0; t < t1; t += STEP) {
    const { foot_l: left, foot_r: right } = jointsAt(track, t);
    closest = Math.min(closest, left[0] - right[0]);
    widest = Math.max(widest, left[0] - right[0]);
  }
  return { where, closest, widest };
};

const chase = (track: ActorTrack, { t0, t1 }: ActorSegment, where: string): Chase => {
  // Outfielders have time to come round, at worst all the way for a ball over their head, and to
  // slow down and square up.
  const [opens, squares] = track.role.endsWith("F") ? [0.55, 0.46] : [0.24, 0.3];
  let astray = 0;
  for (let t = t0 + opens; t < t1 - squares; t += STEP) {
    const [a, b] = [sampleRoot(track, t), sampleRoot(track, t + STEP)];
    const going = Math.atan2(b.at[0] - a.at[0], b.at[1] - a.at[1]);
    astray = Math.max(astray, Math.abs(degreesBetween(going, a.yaw)));
  }
  return { where, astray };
};

const hipSpeed = (track: ActorTrack, from: number, until: number): number => {
  const hipsAt = (t: number) => {
    const { root, scale, pose } = sampleActor(track, t);
    return toWorld(root, scale, pose.pelvis);
  };
  let fastest = 0;
  for (let t = from; t < until; t += STEP) {
    const [a, b] = [hipsAt(t), hipsAt(t + STEP)];
    fastest = Math.max(fastest, Math.hypot(b[0] - a[0], b[2] - a[2]) / STEP);
  }
  return fastest;
};

/** Metres a pitcher goes back toward second base for a ball hit right at them. */
const retreat = (track: ActorTrack, catches: number): number => {
  const hipsAt = (t: number): number => {
    const { root, scale, pose } = sampleActor(track, t);
    return toWorld(root, scale, pose.pelvis)[2];
  };
  const [delivery] = track.segments
    .filter(({ motion, t0 }) => /^pitch_(windup|stretch)/.test(motion) && t0 < catches)
    .slice(-1);
  let back = 0;
  for (let t = delivery.t1; t < catches; t += STEP)
    back = Math.max(back, hipsAt(delivery.t1) - hipsAt(t));
  return back;
};

const measure = (script: PlayScript, track: ActorTrack): void => {
  for (const { motion, t0, t1 } of track.segments)
    if (motion === "field_shuffle")
      footSpeeds.push({
        where: label(script, track.role, t0),
        speed: footSpeed(track, t0, t1 + 0.3),
      });
  track.segments.forEach((segment, i) => {
    const { motion, t0, params, offset } = segment;
    if (!GROUNDERS.has(motion) || offset > 0.05 || i === 0) return;
    const catches = t0 + (motion === "field_backhand" ? 0.52 : 0.5);
    const where = label(script, track.role, t0);
    const steps = track.segments.slice(Math.max(0, i - 2), i);
    const slide = steps.find((s) => s.motion === "field_shuffle");
    const run = steps.find((s) => s.motion === "jog" || s.motion === "run");
    const { event } = script;
    if (track.role === "P" && event.kind === "pitch" && event.result === "ground_out")
      retreats.push({ where, back: retreat(track, catches) });
    if (slide) sideSteps.push(sideStep(track, slide, where));
    // A jog out to the position, long before a warm-up grounder, is not going after one.
    if (run && t0 - run.t1 < 0.2) chases.push(chase(track, run, where));
    const started = slide ?? run;
    if (started) hipSpeeds.push({ where, speed: hipSpeed(track, started.t0, catches) });
    if (motion === "field_backhand") {
      const joints = jointsAt(track, catches);
      const bare = params.side === "L" ? joints.hand_l : joints.hand_r;
      const [left, right] = [joints.foot_l, joints.foot_r];
      backhands.push({
        where,
        bareHand: bare[1] - joints.pelvis[1],
        knee: Math.min(joints.calf_l[1], joints.calf_r[1]),
        lunge: Math.hypot(left[0] - right[0], left[2] - right[2]),
      });
    }
  });
};

/** Games differ a lot in how many side steps they need. */
const seenEnough = (): boolean =>
  retreats.length > 2 && sideSteps.length > 4 && chases.length > 20 && backhands.length > 6;

beforeAll(async () => {
  for (const seed of [42, 7, 6, 8, 9, 10, 11, 12]) {
    if (seenEnough()) return;
    for (const script of filmGame(seed)) {
      await takeTurn();
      for (const track of script.actors) measure(script, track);
    }
  }
}, 600_000);

it("sees enough of each", () => {
  expect(seenEnough()).toBe(true);
});

it("side steps never cross the feet or do the splits", () => {
  // Two recorded men guarding (Carnegie Mellon, 78_26 and 102_25) spread them 1.25 m at most.
  expect(sideSteps.filter(({ closest }) => closest < 0.12)).toEqual([]);
  expect(sideSteps.filter(({ widest }) => widest > 1.3)).toEqual([]);
});

it("someone running to a grounder faces the way they go, not the plate", () => {
  expect(chases.filter(({ astray }) => astray > 50)).toEqual([]);
});

it("a pitcher does not back up for a ball hit right at them", () => {
  expect(retreats.length).toBeGreaterThan(0);
  expect(retreats.filter(({ back }) => back > 0.3)).toEqual([]);
});

it("nobody is swept along faster than an infielder runs", () => {
  expect(hipSpeeds.filter(({ speed }) => speed > 10)).toEqual([]);
});

it("no foot jumps during a side step or after it", () => {
  expect(footSpeeds.filter(({ speed }) => speed > 16)).toEqual([]);
});

it("a backhand is a long low step with the bare hand down, not a drop to one knee", () => {
  expect(backhands.filter(({ bareHand }) => bareHand > 0.15)).toEqual([]);
  expect(backhands.filter(({ knee }) => knee < 0.1)).toEqual([]);
  expect(backhands.filter(({ lunge }) => lunge < 0.75)).toEqual([]);
});
