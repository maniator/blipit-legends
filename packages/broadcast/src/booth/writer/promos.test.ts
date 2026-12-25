import { describe, expect, it } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { airGame, makeNamedMatchup } from "../testing/transcript";
import { sponsorOf } from "./commercials";
import { RADIO_SHOWS, TV_SHOWS } from "./phrases/promos";
import { promoOf } from "./promos";

const SEEDS = [1, 2, 3, 4];
const SPOTS = {
  television: TV_SHOWS.map(({ lines }) => [...lines]),
  radio: RADIO_SHOWS.map(({ lines }) => [...lines]),
};
const LINES = new Set([...SPOTS.television, ...SPOTS.radio].flat());

/** The promos of a whole game with the timing of the 3D view. */
const heardIn = (seed: number, options: Parameters<typeof airGame>[2]) => {
  const initial = makeNamedMatchup(seed);
  return airGame(playGame(seed, initial).events, initial, options).flatMap(
    ({ beat, event, heard }) => {
      const said = heard.map(({ text }) => text).filter((text) => LINES.has(text));
      return said.length ? [{ beat, event, said }] : [];
    },
  );
};

describe("promos between innings", { timeout: 300_000 }, () => {
  it.each(["television", "radio"] as const)("are whole, and at most one a game on %s", (style) => {
    const games = SEEDS.map((seed) => heardIn(seed, { style }));
    expect(games.flat().length).toBeGreaterThan(1);
    for (const spots of games) {
      expect(spots.length).toBeLessThan(2);
      for (const { beat, said, event } of spots) {
        expect(beat).toBe("half_break");
        expect(SPOTS[style]).toContainEqual(said);
        expect(sponsorOf(event.before)).toBeNull();
        expect(promoOf(event.before, style)).toEqual(said);
      }
    }
  });

  it("are left out when the game is played fast", () => {
    for (const seed of SEEDS) expect(heardIn(seed, { pacing: "fast" })).toEqual([]);
  });
});
