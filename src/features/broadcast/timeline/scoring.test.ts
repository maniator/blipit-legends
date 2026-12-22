import type { GroundPoint } from "@feat/broadcast/field/geometry";
import { distance, UMPIRE_SPOTS } from "@feat/broadcast/field/geometry";
import { expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { buildPlayScript } from "./buildScript";
import { sampleRoot } from "./sampling";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";

const HOME: GroundPoint = [0, 0];

/** The owner, on a home run: "why does the player stop short at home and then turn around?" */
it("nobody who scores standing up stops on the plate or runs through the umpire", () => {
  const seen = { home: 0, away: 0 };
  for (const seed of [9, 10, 11]) {
    let stage: Stage | null = null;
    for (const event of playGame(seed).events) {
      const script = buildPlayScript(event, { stage, pacing: "realistic" });
      stage = stageAfter(script);
      if (event.kind !== "pitch" || event.result === "homerun" || event.result === "walk") continue;
      for (const { from, to } of event.moves) {
        if (to !== "home" || from === "batter") continue;
        const track = script.actors.find(({ role }) => role === `runner_${from + 1}`)!;
        if (track.segments.some(({ motion }) => motion === "slide_feet")) continue;
        const name = `seed ${seed} #${event.seq} runner_${from + 1}`;
        let t = 0;
        while (t < script.duration && distance(sampleRoot(track, t).at, HOME) > 0.4) t += 0.02;
        expect(t, name).toBeLessThan(script.duration);
        for (let near = t - 0.5; near < t + 0.8; near += 0.05)
          expect(sampleRoot(track, near).speed, name).toBeGreaterThan(1);
        for (let after = t; after < Math.min(script.duration, track.visible[1]); after += 0.05)
          expect(
            distance(sampleRoot(track, after).at, UMPIRE_SPOTS.plate),
            `${name} ${(after - t).toFixed(1)}`,
          ).toBeGreaterThan(0.7);
        seen[event.battingTeam === 1 ? "home" : "away"] += 1;
      }
    }
  }
  expect(Math.min(seen.home, seen.away)).toBeGreaterThan(2);
}, 60_000);
