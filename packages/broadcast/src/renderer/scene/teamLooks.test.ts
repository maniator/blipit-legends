import { autoTeamColors } from "@shared/utils/teamColors";
import { describe, expect, it } from "vitest";

import { teamLooks } from "./teamLooks";

const game = {
  teams: ["ct_a", "ct_b"],
  teamLabels: ["River City Eagles", "Lakewood"],
} as Parameters<typeof teamLooks>[0];

describe("teamLooks", () => {
  it("dresses teams that picked nothing in their automatic colors", () => {
    const [away, home] = teamLooks(game);
    expect(away).toEqual({ ...autoTeamColors("ct_a"), home: false, abbreviation: "RCE" });
    expect(home).toMatchObject({ ...autoTeamColors("ct_b"), home: true });
  });

  it("uses the colors and abbreviation saved in the team editor", () => {
    const colors = { primary: "#ffd700", secondary: "#1d1d1f" };
    const [away, home] = teamLooks(game, { ct_a: { colors, abbreviation: "EAG" } });
    expect(away).toEqual({ ...colors, home: false, abbreviation: "EAG" });
    expect(home).toMatchObject(autoTeamColors("ct_b"));
  });

  it("keeps both colors when the teams picked the same ones", () => {
    const colors = { primary: "#0b2a5b", secondary: "#c8102e" };
    const [away, home] = teamLooks(game, { ct_a: { colors }, ct_b: { colors } });
    expect(away).toMatchObject({ ...colors, home: false });
    expect(home).toMatchObject({ ...colors, home: true });
  });

  it("keeps a team's colors when it plays itself", () => {
    const [away, home] = teamLooks({ ...game, teams: ["ct_a", "ct_a"] });
    expect(away.primary).toBe(home.primary);
    expect(away.home).toBe(false);
    expect(home.home).toBe(true);
  });
});
