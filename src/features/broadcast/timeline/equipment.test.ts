import type { PlayEvent } from "@feat/gameplay/context/index";
import { expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { takeTurn } from "@test/helpers/takeTurn";

import { buildPlayScript } from "./buildScript";
import { sampleActor, sampleBall } from "./sampling";
import type { Stage } from "./stage";
import { stageAfter } from "./stage";

vi.setConfig({ testTimeout: 60_000 });

it("never lets a bat or the ball appear or vanish in a complete game", async () => {
  const problems: string[] = [];
  for (const seed of [11, 42]) {
    let stage: Stage | null = null;
    for (const event of playGame(seed).events as PlayEvent[]) {
      await takeTurn();
      const script = buildPlayScript(event, { stage, pacing: "realistic" });
      const batter = script.actors.find((a) => a.role === "batter");
      let hadBat = true;
      for (let t = 0; t < script.duration; t += 0.25) {
        if (!sampleBall(script, t)) problems.push(`#${event.seq} no ball at ${t}`);
        if (!batter || t < batter.visible[0] || t > batter.visible[1]) continue;
        const { hasBat, pose } = sampleActor(batter, t);
        if (hasBat && !pose.batDir) problems.push(`#${event.seq} empty hands at ${t}`);
        if (hasBat && !hadBat) problems.push(`#${event.seq} bat from nowhere at ${t}`);
        hadBat = hasBat;
      }
      stage = stageAfter(script);
    }
  }
  expect(problems.slice(0, 12)).toEqual([]);
});
