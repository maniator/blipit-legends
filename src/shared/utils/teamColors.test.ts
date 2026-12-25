import { luminance, pickClubColors } from "@blipit/league";
import { describe, expect, it } from "vitest";

import {
  autoTeamColors,
  smallTextOn,
  TEAM_COLOR_OPTIONS,
  teamColorsOf,
  textOn,
  uniformColors,
} from "./teamColors";

const NAVY_RED = { primary: "#0b2a5b", secondary: "#c8102e" };
const GREEN_GOLD = { primary: "#0a5c3a", secondary: "#e0a526" };

describe("autoTeamColors", () => {
  // Recorded from the 3D mode's own code, so teams keep the colors they wear there.
  it.each([
    ["ct_a", "#9d1c2b"],
    ["ct_b", "#0f6b73"],
    ["ct_c", "#1d1d1f"],
    ["ct_d", "#263746"],
    ["ct_e", "#7a2b1d"],
    ["ct_f", "#0a5c3a"],
    ["ct_h", "#1757a6"],
    ["ct_demo_lakewood", "#c25a12"],
  ])("gives %s its established main color", (id, primary) => {
    expect(autoTeamColors(id).primary).toBe(primary);
  });

  it("only uses colors that the editor offers", () => {
    const offered = TEAM_COLOR_OPTIONS.map((option) => option.value);
    for (let i = 0; i < 200; i++) {
      const { primary, secondary } = autoTeamColors(`ct_${i}`);
      expect(offered).toContain(primary);
      expect(offered).toContain(secondary);
    }
  });
});

describe("colors of new generated teams", () => {
  it("are colors that the editor offers", () => {
    const offered = TEAM_COLOR_OPTIONS.map((option) => option.value);
    const teams = Array.from({ length: 80 }, (_, i) => ({
      city: `City ${i}`,
      nickname: "Hoppers",
      autogen: { baseSeed: "s" },
    }));
    for (const { primary, secondary } of pickClubColors(teams)) {
      expect(offered).toContain(primary);
      expect(offered).toContain(secondary);
    }
  });
});

describe("teamColorsOf", () => {
  it("prefers the saved colors", () => {
    expect(teamColorsOf({ id: "ct_a", colors: GREEN_GOLD })).toEqual(GREEN_GOLD);
  });

  it("falls back to the automatic colors", () => {
    expect(teamColorsOf({ id: "ct_a" })).toEqual(autoTeamColors("ct_a"));
  });
});

describe("uniformColors", () => {
  it("dresses the home team in white with team-color lettering", () => {
    const home = uniformColors(NAVY_RED, "home");
    expect(home.jersey).toBe(home.pants);
    expect(home).toMatchObject({ cap: "#0b2a5b", capLetter: "#f5f5f2", lettering: "#0b2a5b" });
  });

  it("dresses the road team in gray with team-color lettering", () => {
    const road = uniformColors(NAVY_RED, "road");
    expect(road.jersey).toBe("#9ea2a7");
    expect(road.pants).toBe("#9ea2a7");
    expect(road.cap).toBe("#0b2a5b");
    expect(road.lettering).toBe("#0b2a5b");
  });

  it("takes the clearer accent for letters when the main color is weak on the jersey", () => {
    const home = uniformColors({ primary: "#f28c28", secondary: "#1d1d1f" }, "home");
    expect(home.lettering).toBe("#1d1d1f");
  });

  it("falls back to black or white letters when neither team color can be read", () => {
    expect(uniformColors({ primary: "#a7b1b7", secondary: "#e8d9b5" }, "road").lettering).toBe(
      "#17181b",
    );
    expect(uniformColors({ primary: "#f2f2f2", secondary: "#e8d9b5" }, "home").lettering).toBe(
      "#17181b",
    );
  });

  it("keeps letters at a 3:1 contrast on the cap and both jerseys", () => {
    const ratio = (a: string, b: string) => {
      const [low, high] = [luminance(a), luminance(b)].sort((x, y) => x - y);
      return (high + 0.05) / (low + 0.05);
    };
    for (const { value: primary } of TEAM_COLOR_OPTIONS) {
      for (const { value: secondary } of TEAM_COLOR_OPTIONS) {
        for (const site of ["home", "road"] as const) {
          const uniform = uniformColors({ primary, secondary }, site);
          expect(ratio(uniform.jersey, uniform.lettering)).toBeGreaterThanOrEqual(3);
          expect(ratio(uniform.cap, uniform.capLetter)).toBeGreaterThanOrEqual(3);
        }
      }
    }
  });
});

describe("smallTextOn", () => {
  it.each([
    ["#0b2a5b", "#ffffff"],
    ["#ffd700", "#000000"],
  ])("writes on %s in %s", (background, ink) => {
    expect(smallTextOn(background)).toBe(ink);
  });
});

describe("textOn", () => {
  it.each([
    ["#0b2a5b", "#f5f5f2"],
    ["#ffd700", "#17181b"],
  ])("writes on %s in %s", (background, ink) => {
    expect(textOn(background)).toBe(ink);
  });
});
