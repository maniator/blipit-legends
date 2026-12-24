import { BASES, distance } from "@blipit/scene3d/field/geometry";
import { sampleActor, sampleBall, sampleRoot } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { describe, expect, it } from "vitest";

import { playUntil } from "@test/helpers/broadcast";

import { ending, filmUntil } from "../regressions/games.testHelper";
import { buildPlayScript } from "./buildScript";

const INFIELD = new Set(["1B", "2B", "3B", "SS"]);
const plays = playUntil(11, {
  wanted: (event) => event.kind === "pitch" && event.result === "homerun" && !event.endsGame,
  count: 3,
}).flat();
const film = (wanted: string): PlayScript[] =>
  plays
    .filter((event) => event.kind === "pitch" && event.result === wanted && !event.endsGame)
    .map((event) => buildPlayScript(event, { stage: null, pacing: "realistic" }));
const doing = ({ segments }: ActorTrack, t: number) =>
  segments.filter((segment) => segment.t0 <= t).pop()!.motion;

describe("fielders away from the ball", () => {
  it("stay at the bag they guard instead of drifting back into a runner", () => {
    let guarding = 0;
    for (const script of ["homerun", "single", "double"].flatMap(film))
      for (const actor of script.actors.filter(({ role }) => INFIELD.has(role)))
        for (const { motion, t0 } of actor.segments) {
          const { at } = sampleRoot(actor, t0);
          if (!BASES.some((bag) => distance(bag, at) < 2.9)) continue;
          if (motion === "field_watch") guarding++;
          expect(motion, `#${script.event.seq} ${actor.role} at ${t0.toFixed(1)}`).not.toBe(
            "field_drift",
          );
        }
    expect(guarding).toBeGreaterThan(10);
  });

  it("stay out of the way of a home run trot", async () => {
    // From where the last play left them, or nobody would be near the way to second.
    const wanted = ending("homerun");
    const scripts = await filmUntil(11, { wanted, count: 5 });
    for (const script of scripts.filter(({ event }) => wanted(event))) {
      const trots = script.actors.filter(({ role }) => /^(batter|runner_\d)$/.test(role));
      for (const actor of script.actors.filter(({ role }) => INFIELD.has(role)))
        for (let t = script.revealAt; t < script.revealAt + 20; t += 0.1)
          for (const trot of trots) {
            const metres = distance(sampleRoot(trot, t).at, sampleRoot(actor, t).at);
            expect(metres, `#${script.event.seq} ${actor.role} at ${t.toFixed(1)}`).toBeGreaterThan(
              0.6,
            );
          }
    }
  }, 300_000);

  it("turn to look at a home run on its way out", () => {
    const homers = film("homerun");
    expect(homers.length).toBeGreaterThan(2);
    for (const script of homers) {
      const t = script.revealAt - 0.2;
      const ball = sampleBall(script, t)!;
      for (const actor of script.actors.filter(({ role }) => INFIELD.has(role))) {
        const { root } = sampleActor(actor, t);
        const toward = Math.atan2(ball[0] - root.at[0], ball[2] - root.at[1]);
        const off = Math.atan2(Math.sin(toward - root.yaw), Math.cos(toward - root.yaw));
        expect(Math.abs(off), `#${script.event.seq} ${actor.role}`).toBeLessThan(0.7);
      }
    }
  });

  it("step back for a home run trot only once the ball is out, or a runner is on them", () => {
    let moved = 0;
    for (const script of film("homerun"))
      for (const { role, segments } of script.actors) {
        if (!INFIELD.has(role)) continue;
        for (const { motion, t0 } of segments) {
          if (motion !== "field_shuffle") continue;
          moved += 1;
          const on = script.actors.some(
            (runner) =>
              role === "3B" && /^runner_/.test(runner.role) && Math.abs(t0 - script.revealAt) < 3,
          );
          if (!on) expect(t0, `#${script.event.seq} ${role}`).toBeGreaterThan(script.revealAt);
        }
      }
    expect(moved).toBeGreaterThan(0);
  });

  it.each(["homerun", "single", "double"])("nobody is left in a crouch after a %s", (result) => {
    for (const script of film(result)) {
      const end = script.duration - 0.1;
      const crouched = script.actors.filter((actor) =>
        ["field_ready", "field_watch"].includes(doing(actor, end)),
      );
      expect(crouched.map(({ role }) => role)).toEqual([]);
    }
  });
});
