import { solePoint } from "@blipit/scene3d/motion/reach";
import { getMotionInfo } from "@blipit/scene3d/motion/sample";
import { legBends, momentOf } from "@blipit/scene3d/motion/testProbe";
import type { MotionName } from "@blipit/scene3d/motion/types";
import { sampleActor, toWorld } from "@blipit/scene3d/timeline/sampling";
import type { ActorTrack } from "@blipit/scene3d/timeline/types";
import { describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import { buildPlayScript } from "./buildScript";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";

/** Both catch the ball at the same moment. */
const DIVES = new Set<MotionName>(["field_dive", "field_layout"]);
const SIDES = ["l", "r"] as const;
const { markers } = getMotionInfo("field_dive");

// Reported by Naftali on 2026-12-22 for the slides, "their feet broke"; the dive had it too.
describe.each([
  ["dive to the forehand", "field_dive", [1.7, 0.35, 0.4]],
  ["dive to the backhand", "field_dive", [-1.5, 0.35, 0.3]],
  ["dive out of a run", "field_layout", [0.2, 0.3, 3.5]],
] as const)("a fielder's %s", (_, motion, target) => {
  it("turns no foot further than an ankle goes, and keeps the shoes out of the ground", () => {
    const { duration } = getMotionInfo(motion);
    for (let t = 0; t < duration; t += 1 / 60) {
      const { pose } = momentOf(motion, t, { side: "R", target: [...target] });
      for (const side of SIDES) {
        const { ankle, footTwist, footTilt } = legBends(pose, side);
        const at = `${side} foot at ${t.toFixed(2)}`;
        expect(ankle, `${at}, up`).toBeLessThan(40);
        expect(ankle, `${at}, pointed`).toBeGreaterThan(-55);
        expect(Math.abs(footTwist), `${at}, turned`).toBeLessThan(35);
        expect(Math.abs(footTilt), `${at}, on its side`).toBeLessThan(35);
        expect(solePoint(pose, side)[1], at).toBeGreaterThan(-0.015);
      }
    }
  });
});

it("in whole games no foot jumps or turns too far from the catch until the fielder gets up", async () => {
  const dives: { id: string; track: ActorTrack; t0: number }[] = [];
  for (const seed of [19, 23, 31]) {
    let stage: Stage | null = null;
    for (const event of playGame(seed).events) {
      await takeTurn();
      const script = buildPlayScript(event, { stage, pacing: "realistic" });
      stage = stageAfter(script);
      for (const track of script.actors)
        for (const { motion, t0, offset } of track.segments)
          if (DIVES.has(motion))
            dives.push({ id: `${seed} #${event.seq} ${track.role}`, track, t0: t0 - offset });
    }
  }
  expect(dives.length).toBeGreaterThan(2);
  for (const { id, track, t0 } of dives) {
    const caught = t0 + markers.catch!;
    for (const side of SIDES) {
      const toeAt = (t: number) => {
        const { pose, root, scale } = sampleActor(track, t);
        return toWorld(root, scale, solePoint(pose, side));
      };
      let was = toeAt(caught - 0.1);
      for (let t = caught - 0.1 + 1 / 240; t < caught + 0.7; t += 1 / 240) {
        const now = toeAt(t);
        const moved = Math.hypot(...now.map((v, i) => v - was[i]));
        // Fourteen metres a second: quicker than any foot in a dive.
        expect(moved, `${id} ${side} at ${(t - t0).toFixed(2)}`).toBeLessThan(0.06);
        was = now;
        if (t < caught + 0.05) continue;
        const { ankle, footTwist, footTilt } = legBends(sampleActor(track, t).pose, side);
        for (const turned of [ankle, footTwist, footTilt])
          expect(Math.abs(turned), `${id} ${side} at ${(t - t0).toFixed(2)}`).toBeLessThan(45);
      }
    }
  }
}, 300_000);
