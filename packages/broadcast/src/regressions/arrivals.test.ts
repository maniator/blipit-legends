import { sampleActor, sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { beforeAll, expect, it } from "vitest";

import { degreesBetween, distance, filmGame, isShown, jointsOf, label } from "./games.testHelper";

let game: PlayScript[] = [];
beforeAll(() => {
  game = filmGame(42);
}, 300_000);

const FRAME = 1 / 30;
/** Metres from the plate, between it and the on-deck circle. */
const NEAR = 9;
/** A stroll, metres a second. The reported batters jogged in at 4.9. */
const STROLL = 2.2;
/** Degrees of turning while standing in place. The reported ones spun round by 150 to 170. */
const SHUFFLE = 60;

/** Reported: the next batter runs to the bag, skids on their heels and then spins around. */
it("the next batter walks in and arrives facing the plate", () => {
  const problems: string[] = [];
  let arrivals = 0;
  for (const script of game) {
    const batter = script.actors.find((a) => a.role === "batter");
    const stance = batter?.segments.find((s) => s.motion === "bat_stance")?.t0;
    if (!batter || !stance || distance(sampleRoot(batter, 0).at, [0, 0]) < 5) continue;
    arrivals++;
    let top = 0;
    let turned = 0;
    for (let t = batter.visible[0]; t < stance; t += FRAME) {
      // Between innings the leadoff hitter first jogs in from the field to the dugout.
      if (distance(sampleRoot(batter, t).at, [0, 0]) > NEAR) continue;
      const [now, next] = [sampleRoot(batter, t), sampleRoot(batter, t + FRAME)];
      top = Math.max(top, now.speed);
      if (now.speed < 0.3 && next.speed < 0.3)
        turned += Math.abs(degreesBetween(next.yaw, now.yaw));
    }
    if (top > STROLL) problems.push(`${label(script, "batter", 0)}: ${top.toFixed(1)} m/s`);
    if (turned > SHUFFLE)
      problems.push(`${label(script, "batter", 0)}: spun ${turned.toFixed(0)}°`);
  }
  expect(arrivals).toBeGreaterThan(40);
  expect(problems.slice(0, 10)).toEqual([]);
}, 300_000);

/** Change of a foot's speed within one frame, m/s. The reported jumps reached 25. */
const JOLT = 12;

/** Found in review: legs jump when a hitter leaving the box breaks into a run. */
it("runs out of the box without the legs jumping", () => {
  const problems: string[] = [];
  let starts = 0;
  for (const script of game) {
    const batter = script.actors.find((a) => a.role === "batter");
    const run = batter?.segments.find(
      ({ motion }, i) => motion === "run" && batter.segments[i - 1]?.motion === "bat_drop_run",
    );
    if (!batter || !run || !isShown(batter, run.t0)) continue;
    starts++;
    for (const foot of ["foot_l", "foot_r"] as const) {
      const at = (t: number): readonly number[] => {
        const { root, pose, scale } = sampleActor(batter, t);
        const [x, y, z] = jointsOf(pose)[foot].map((v) => v * scale);
        const [c, s] = [Math.cos(root.yaw), Math.sin(root.yaw)];
        return [root.at[0] + x * c + z * s, y, root.at[1] - x * s + z * c];
      };
      let speed: number | null = null;
      for (let t = run.t0 - 0.3; t < run.t0 + 0.5; t += FRAME) {
        const now = distance(at(t + FRAME), at(t)) / FRAME;
        if (speed !== null && Math.abs(now - speed) > JOLT)
          problems.push(`${label(script, foot, t)}: ${Math.abs(now - speed).toFixed(0)} m/s`);
        speed = now;
      }
    }
  }
  expect(starts).toBeGreaterThan(20);
  expect(problems.slice(0, 10)).toEqual([]);
}, 300_000);
