import { commercialBefore, SPONSORS } from "@blipit/scene3d/timeline/commercials";
import { describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { airGame, makeNamedMatchup } from "../testing/transcript";
import { commercialLines } from "./commercials";

const SPOTS = SPONSORS.map((sponsor) => commercialLines(sponsor).map(({ text }) => text));
const LINES = new Set(SPOTS.flat());

/** What is heard of the commercials in a whole game with the timing of the 3D view. */
const heardIn = (seed: number, options: Parameters<typeof airGame>[2]) => {
  const initial = makeNamedMatchup(seed);
  return airGame(playGame(seed, initial).events, initial, options).flatMap(
    ({ beat, event, heard }) => {
      const said = heard.map(({ text }) => text).filter((text) => LINES.has(text));
      return said.length ? [{ beat, event, said }] : [];
    },
  );
};

describe("commercials between innings", { timeout: 300_000 }, () => {
  it.each(["television", "radio"] as const)("are whole, rare and never the same on %s", (style) => {
    for (const seed of [1, 2, 3]) {
      const spots = heardIn(seed, { style });
      expect(spots.length).toBeGreaterThan(0);
      expect(spots.length).toBeLessThan(3);
      expect(spots.every(({ beat }) => beat === "half_break")).toBe(true);
      for (const { said, event } of spots) {
        expect(SPOTS).toContainEqual(said);
        const sponsor = commercialBefore(
          `game-${seed}`,
          event.before.inning,
          event.before.atBat as 0 | 1,
        );
        expect(said).toEqual(SPOTS[SPONSORS.indexOf(sponsor!)]);
      }
      expect(new Set(spots.map(({ said }) => said[0])).size).toBe(spots.length);
    }
  });

  it("are left out when the game is played fast", () => {
    for (const seed of [1, 2, 3]) expect(heardIn(seed, { pacing: "fast" })).toEqual([]);
  });

  it("are heard whole or not at all at the brisk pace", () => {
    const spots = [1, 2, 3].flatMap((seed) => heardIn(seed, { pacing: "brisk" }));
    for (const { said } of spots) expect(SPOTS).toContainEqual(said);
  });
});
