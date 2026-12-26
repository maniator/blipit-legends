import { expect, it } from "vitest";

import { autogenVersionFor } from "./generateLeagueTeams";
import { generateSeasonTeams } from "./generateSeasonTeams";

it("makes teams of 26 with a version of their own, so no saved team of 20 is taken for one", () => {
  const recipe = {
    theme: "classic",
    parity: "mixed",
    masterSeed: "m",
    autogenSubSeed: "s",
  } as const;
  for (const count of [8, 16]) {
    const teams = generateSeasonTeams({ ...recipe, count, version: autogenVersionFor(count) });
    for (const { roster, autogen } of teams) {
      const { lineup, bench = [], pitchers } = roster;
      expect([lineup.length, bench.length, pitchers.length]).toEqual([9, 4, 13]);
      expect(autogen.version).toBeGreaterThan(4);
    }
  }
});
