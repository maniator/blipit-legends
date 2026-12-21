import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { buildPlayScript } from "./buildScript";
import { sampleRoot } from "./sampling";

const walks = [1, 2, 3]
  .flatMap((seed) => playGame(seed).events)
  .filter((e): e is PitchEvent => e.kind === "pitch" && e.result === "walk" && !e.endsGame);

describe("a walk", () => {
  it.each(["realistic", "brisk"] as const)("ends with the hitter at first, %s", (pacing) => {
    expect(walks.length).toBeGreaterThan(5);
    for (const event of walks) {
      const script = buildPlayScript(event, { stage: null, pacing });
      const batter = script.actors.find((actor) => actor.role === "batter")!;
      const end = sampleRoot(batter, script.duration);
      expect(Math.hypot(end.at[0] - 19.4, end.at[1] + 19.4)).toBeLessThan(3);
      const late = script.shots.filter((shot) => shot.t > script.revealAt - 1);
      expect(late.some((shot) => shot.kind === "runner" && shot.subject === "batter")).toBe(true);
    }
  });
});
