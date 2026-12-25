import { autoTeamColors, colorsLookAlike } from "@shared/utils/teamColors";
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

  it("changes the road team when both picked the same color", () => {
    const colors = { primary: "#0b2a5b", secondary: "#c8102e" };
    const [away, home] = teamLooks(game, { ct_a: { colors }, ct_b: { colors } });
    expect(home).toMatchObject({ ...colors, home: true });
    expect(away.fanColors).toEqual(colors);
    expect(away.home).toBe(false);
    expect(colorsLookAlike(away.primary, home.primary)).toBe(false);
  });

  it("tells a team apart from itself", () => {
    const [away, home] = teamLooks({ ...game, teams: ["ct_a", "ct_a"] });
    expect(away.home).toBe(false);
    expect(home.home).toBe(true);
    expect(colorsLookAlike(away.primary, home.primary)).toBe(false);
  });
});
