import { CURRENT_RULESET_VERSION } from "@blipit/league";
import { describe, expect, it } from "vitest";

import { generateSchedule } from "./generateSchedule";

describe("generateSchedule", () => {
  it("gives every game its own permanent ID", () => {
    const { games } = generateSchedule({
      masterSeed: "seed",
      leagueIndex: 0,
      rulesetVersion: CURRENT_RULESET_VERSION,
      teamIds: ["ct_a", "ct_b"],
      gamesPerTeam: 4,
      seriesLength: 2,
      seasonId: "sn_1",
      seasonTeamIdByCustomTeamId: { ct_a: "st_a", ct_b: "st_b" },
    });
    const ids = games.map(({ id }) => id);
    expect(ids.length).toBeGreaterThan(0);
    expect(new Set(ids).size).toBe(ids.length);
    expect(ids.every((id) => /^sg_[\w-]{8,}$/.test(id))).toBe(true);
  });
});
