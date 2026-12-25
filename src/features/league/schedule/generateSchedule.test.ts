import { CURRENT_RULESET_VERSION } from "@blipit/league";
import { describe, expect, it } from "vitest";

import { generateSchedule } from "./generateSchedule";

const schedule = () =>
  generateSchedule({
    masterSeed: "seed",
    rulesetVersion: CURRENT_RULESET_VERSION,
    teamIds: ["ct_a", "ct_b"],
    gamesPerTeam: 4,
    seriesLength: 2,
    seasonId: "sn_1",
    seasonTeamIdByCustomTeamId: { ct_a: "st_a", ct_b: "st_b" },
  }).games;

describe("generateSchedule", () => {
  it("gives every game its own permanent ID", () => {
    const games = schedule();
    const ids = games.map(({ id }) => id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => /^sg_[\w-]{8,}$/.test(id))).toBe(true);
  });

  it("gives every game a random seed, which nothing about the season or the teams decides", () => {
    // The same season, teams and master seed twice: only chance is left to tell them apart.
    const [first, second] = [schedule(), schedule()];
    const slots = (games: typeof first) =>
      games.map(({ gameDay, homeSeasonTeamId }) => [gameDay, homeSeasonTeamId]);
    expect(slots(first)).toEqual(slots(second));
    const seeds = [...first, ...second].map(({ derivedSeed }) => derivedSeed);
    expect(new Set(seeds).size).toBe(8);
    for (const seed of seeds) {
      // What the game's generator can read: 32 bits in base 36.
      expect(seed).toMatch(/^[0-9a-z]{1,7}$/);
      expect(parseInt(seed, 36)).toBeLessThan(2 ** 32);
    }
  });
});
