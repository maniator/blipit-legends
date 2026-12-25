import { describe, expect, it } from "vitest";

import { seasonShirtNumbers } from "./seasonShirtNumbers";

const seasonTeam = (lineup: object[]) => ({
  customTeamId: "ct_a",
  rosterSnapshot: { lineup, pitchers: [{ id: "pl_p" }] },
});

describe("seasonShirtNumbers", () => {
  it("uses the numbers a season has locked in, whatever the team wears now", () => {
    const team = seasonTeam([{ id: "pl_a", jerseyNumber: 7 }]);
    expect(seasonShirtNumbers(team, [{ id: "pl_a", jerseyNumber: 30 }]).get("pl_a")).toBe(7);
  });

  it("takes them from the players for a season from before numbers were saved", () => {
    const saved = [
      { id: "pl_a", jerseyNumber: 30 },
      { id: "pl_p", jerseyNumber: 12 },
    ];
    expect(Object.fromEntries(seasonShirtNumbers(seasonTeam([{ id: "pl_a" }]), saved))).toEqual({
      pl_a: 30,
      pl_p: 12,
    });
  });

  it("still numbers players who are gone, and a team without a roster", () => {
    expect(seasonShirtNumbers(seasonTeam([{ id: "pl_a" }]), []).size).toBe(2);
    expect(seasonShirtNumbers({ customTeamId: "ct_a", rosterSnapshot: {} }, []).size).toBe(0);
  });
});
