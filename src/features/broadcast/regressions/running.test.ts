import { FIRST } from "@blipit/scene3d/field/geometry";
import { getMotionInfo } from "@blipit/scene3d/motion";
import { solePoint } from "@blipit/scene3d/motion/reach";
import { sampleActor, sampleRoot, toWorld } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { beforeAll, expect, it } from "vitest";

import {
  distance,
  ending,
  filmGame,
  filmUntil,
  isShown,
  jointsOf,
  label,
} from "./games.testHelper";

let game: PlayScript[] = [];
beforeAll(() => {
  game = filmGame(42);
}, 300_000);

/** An ankle this high belongs to a foot that is off the ground. */
const OFF_GROUND = 0.125;
/** Share of a second a runner of ordinary speed may spend with both feet off the ground. */
const MOST_AIR = 0.72;

/** Reported: a hopping run. Their strides were so long that they hung in the air. */
it("runs without hanging in the air between steps", () => {
  const problems: string[] = [];
  let runs = 0;
  for (const script of game) {
    for (const track of script.actors) {
      for (const { motion, t0, t1 } of track.segments) {
        // Speeding up takes most of a second; from then on it is one steady pace.
        const from = t0 + 0.95;
        if (motion !== "run" || Math.min(t1, script.duration) < from + 1.3) continue;
        if (!isShown(track, from) || !isShown(track, from + 1)) continue;
        const metres = sampleRoot(track, from + 1).travelled - sampleRoot(track, from).travelled;
        // A flat-out sprint does spend most of its time in the air.
        if (metres < 3.5 || metres > 6.5) continue;
        runs++;
        let air = 0;
        for (let i = 0; i < 60; i++) {
          const { foot_l, foot_r } = jointsOf(sampleActor(track, from + i / 60).pose);
          if (Math.min(foot_l[1], foot_r[1]) > OFF_GROUND) air++;
        }
        if (air / 60 > MOST_AIR)
          problems.push(`${label(script, track.role, from)}: ${((air / 60) * 100).toFixed(0)}% up`);
      }
    }
  }
  expect(runs).toBeGreaterThan(100);
  expect(problems.slice(0, 10)).toEqual([]);
}, 300_000);

/** Reported: runners just stop at the base on a hit that gives them room to go on. */
it("rounds first on every single to the outfield", async () => {
  const problems: string[] = [];
  let singles = 0;
  for (const script of await filmUntil(42, { wanted: ending("single"), count: 20 })) {
    const { event } = script;
    if (event.kind !== "pitch" || event.result !== "single") continue;
    const batter = script.actors.find((a) => a.role === "batter")!;
    const contact = script.cues.find((c) => c.kind === "sound" && c.sound.startsWith("bat_"))!.t;
    const fielded = script.ball.find((s) => s.kind === "held" && s.t0 > contact);
    // Beating out an infield single does mean running straight through.
    if (fielded?.kind !== "held" || !fielded.by.endsWith("F")) continue;
    singles++;
    // Toward second is up and to the left of first; running straight through is up and right.
    let along = 0;
    for (let t = 0; t < script.duration; t += 0.05) {
      const [x, z] = sampleRoot(batter, t).at;
      if (z < FIRST[1]) along = Math.max(along, FIRST[0] - x);
    }
    if (along < 3) problems.push(`${label(script, "batter", 0)}: ${along.toFixed(1)} m past`);
  }
  expect(singles).toBeGreaterThan(8);
  expect(problems).toEqual([]);
}, 300_000);

const SPRINT_STARTS = ["bat_drop_run", "bat_bunt_run", "runner_break", "runner_tag_break"];

/** How far, degrees, the higher of the two knees is lifted in front of the hips. */
const kneeLift = (track: ActorTrack, t: number): number => {
  const { root, scale, pose } = sampleActor(track, t);
  const joints = jointsOf(pose);
  const [before, after] = [sampleActor(track, t - 0.05), sampleActor(track, t + 0.05)].map((at) =>
    toWorld(at.root, at.scale, at.pose.pelvis),
  );
  const [x, z] = [after[0] - before[0], after[2] - before[2]];
  const gone = Math.max(1e-6, Math.hypot(x, z));
  const lifts = (["l", "r"] as const).map((side) => {
    const hip = toWorld(root, scale, joints[`thigh_${side}`]);
    const knee = toWorld(root, scale, joints[`calf_${side}`]);
    const ahead = ((knee[0] - hip[0]) * x + (knee[2] - hip[2]) * z) / gone;
    return (Math.atan2(ahead, hip[1] - knee[1]) * 180) / Math.PI;
  });
  return Math.max(...lifts);
};

/** Reported: running with the knees in the air, like jogging in place. */
it("lifts the knees no higher than people do when they start to run", () => {
  const highest = { sprints: [] as [number, string][], jogs: [] as [number, string][] };
  for (const script of game) {
    for (const track of script.actors) {
      for (const [i, { motion, t0, t1 }] of track.segments.entries()) {
        const sprints = SPRINT_STARTS.includes(motion);
        const last = track.segments[i - 1];
        const stood = last && ["stand", "idle", "stand_relaxed"].includes(last.motion);
        if (!sprints && !(stood && (motion === "jog" || motion === "run"))) continue;
        // Out of a crouch the thighs begin high; a sprint counts from its second step.
        const from = t0 + (sprints ? 0.4 : 0.05);
        const to = Math.min(t1, script.duration, sprints ? t1 : t0 + 0.8);
        if (to < from + 0.4 || !isShown(track, from) || !isShown(track, to)) continue;
        let high = 0;
        for (let t = from; t < to; t += 1 / 30) high = Math.max(high, kneeLift(track, t));
        highest[sprints ? "sprints" : "jogs"].push([
          high,
          `${label(script, track.role, t0)}: ${high.toFixed(0)}`,
        ]);
      }
    }
  }
  const over = (kind: keyof typeof highest, most: number): string[] =>
    highest[kind].filter(([high]) => high > most).map(([, where]) => where);
  expect(highest.sprints.length).toBeGreaterThan(20);
  expect(highest.jogs.length).toBeGreaterThan(60);
  expect(over("sprints", 78)).toEqual([]);
  expect(over("jogs", 70)).toEqual([]);
}, 300_000);

/** Found by measuring against the recording: feet skidded half a metre as a start became a run. */
it("goes from the first steps into the run without skidding", () => {
  const skids: number[] = [];
  for (const script of game)
    for (const track of script.actors)
      track.segments.forEach(({ motion, params }, i) => {
        const next = track.segments[i + 1];
        if (next?.motion !== "run" || !getMotionInfo(motion, params).runsOn) return;
        if (!isShown(track, next.t0 - 0.2) || !isShown(track, next.t0 + 0.4)) return;
        let most = 0;
        for (const side of ["l", "r"] as const) {
          let skid = 0;
          let last: readonly [number, number] | null = null;
          for (let t = next.t0 - 0.2; t < next.t0 + 0.4; t += 1 / 60) {
            const { pose, root, scale } = sampleActor(track, t);
            const [x, y, z] = toWorld(root, scale, solePoint(pose, side));
            const down = y < 0.03;
            skid = down && last ? skid + distance(last, [x, z]) : 0;
            last = down ? [x, z] : null;
            most = Math.max(most, skid);
          }
        }
        skids.push(most);
      });
  expect(skids.length).toBeGreaterThan(20);
  expect(Math.max(...skids)).toBeLessThan(0.2);
}, 300_000);

/** Reported: "legs that bend or break when a runner hits the bag". Seen again with a steeper run. */
it("keeps the knees under the hips at speed", () => {
  const WIDE = 18;
  const wide: string[] = [];
  let runs = 0;
  for (const script of game)
    for (const track of script.actors) {
      if (!/^(batter|runner_)/.test(track.role)) continue;
      for (const { motion, t0, t1 } of track.segments) {
        if (motion !== "run") continue;
        runs++;
        let [most, when] = [0, t0];
        for (let t = t0; t < Math.min(t1, script.duration); t += 1 / 60) {
          if (!isShown(track, t) || sampleRoot(track, t).speed < 5) continue;
          const joints = jointsOf(sampleActor(track, t).pose);
          for (const side of ["l", "r"] as const) {
            const thigh = joints[`calf_${side}`].map((v, i) => v - joints[`thigh_${side}`][i]);
            const out = ((side === "l" ? 1 : -1) * thigh[0]) / Math.hypot(...thigh);
            const degrees = (Math.asin(out) * 180) / Math.PI;
            if (degrees > most) [most, when] = [degrees, t];
          }
        }
        if (most > WIDE) wide.push(`${label(script, track.role, when)}: ${most.toFixed(0)}°`);
      }
    }
  expect(runs).toBeGreaterThan(30);
  // Somebody who turns sharply at a base may.
  expect(wide.length / runs, wide.join(", ")).toBeLessThan(0.06);
}, 300_000);

/** Found in review: gentler stops left fielders less time for the way there, so they ran too fast. */
it("has no fielder run faster than a ballplayer can", () => {
  const FIELDERS = /^(P|C|1B|2B|SS|3B|LF|CF|RF)$/;
  const problems: string[] = [];
  for (const script of game)
    for (const track of script.actors) {
      if (!FIELDERS.test(track.role)) continue;
      for (let t = 0; t < script.duration; t += 0.1) {
        const { speed } = sampleRoot(track, t);
        if (isShown(track, t) && speed > 9.2)
          problems.push(`${label(script, track.role, t)}: ${speed.toFixed(1)} m/s`);
      }
    }
  expect(problems.slice(0, 10)).toEqual([]);
}, 300_000);

/** Found in review: whoever scored stood still for a moment and only then went in. */
it("keeps going past the plate after scoring, and never brakes on it", () => {
  const problems: string[] = [];
  let scored = 0;
  for (const script of [...game, ...filmGame(3), ...filmGame(11)]) {
    // Whoever scores the run that wins it stops on purpose, to turn round for the hitter.
    if ("endsGame" in script.event && script.event.endsGame) continue;
    for (const track of script.actors) {
      if (!/^(batter|runner_)/.test(track.role)) continue;
      const over = track.segments.find(({ motion, t0 }) => {
        const { at, speed } = sampleRoot(track, t0);
        return (motion === "run" || motion === "jog") && Math.hypot(...at) < 0.9 && speed > 4;
      });
      if (!over) continue;
      scored++;
      const where = label(script, track.role, over.t0);
      for (let t = over.t0 + 0.1; t < over.t0 + 2.6; t += 0.1) {
        const [was, now] = [t - 0.1, t].map((at) => sampleRoot(track, at).speed);
        if (now < 0.3) problems.push(`${where} stands still ${(t - over.t0).toFixed(1)} s after`);
        if (was - now > 1.6) problems.push(`${where} from ${was.toFixed(1)} to ${now.toFixed(1)}`);
      }
    }
  }
  expect(scored).toBeGreaterThan(2);
  expect(problems).toEqual([]);
}, 300_000);
