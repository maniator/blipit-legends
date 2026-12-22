import { FIRST } from "@blipit/scene3d/field/geometry";
import { sampleActor, sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { beforeAll, expect, it } from "vitest";

import { ending, filmGame, filmUntil, isShown, jointsOf, label } from "./games.testHelper";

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
