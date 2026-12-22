import { describe, expect, it } from "vitest";

import { pickClubColors } from "./clubColors";
import { colorDistance, colorsLookAlike, luminance } from "./colors";
import { type AutogenTheme, generateLeagueTeams } from "./generateLeagueTeams";
import type { TeamColors } from "./types";

const team = (city: string, nickname: string, baseSeed = "s") => ({
  city,
  nickname,
  autogen: { baseSeed },
});

const season = (seed: string, theme: AutogenTheme, count: number) => {
  const teams = generateLeagueTeams({
    count,
    theme,
    parity: "balanced",
    masterSeed: seed,
    autogenSubSeed: "colors",
    rosterMinimums: { lineup: 9, bench: 3, startingPitchers: 5, reliefPitchers: 3 },
  });
  return pickClubColors(teams);
};

const alikePairs = (worn: TeamColors[], alike: (a: TeamColors, b: TeamColors) => boolean) =>
  worn.flatMap((a, i) => worn.slice(i + 1).filter((b) => alike(a, b)));

const contrast = ({ primary, secondary }: TeamColors) => {
  const [low, high] = [luminance(primary), luminance(secondary)].sort((a, b) => a - b);
  return (high + 0.05) / (low + 0.05);
};

describe("pickClubColors", () => {
  it.each(["classic", "scifi", "whimsical", "mix"] as const)(
    "gives the 8 teams of a %s season main colors nobody confuses",
    (theme) => {
      for (let i = 0; i < 40; i++) {
        const same = alikePairs(season(`seed-${i}`, theme, 8), (a, b) =>
          colorsLookAlike(a.primary, b.primary),
        );
        expect(same).toEqual([]);
      }
    },
  );

  it("tells the teams of a big league apart by their accent once main colors run out", () => {
    const worn = season("big", "classic", 24);
    const same = alikePairs(
      worn,
      (a, b) => colorsLookAlike(a.primary, b.primary) && colorsLookAlike(a.secondary, b.secondary),
    );
    expect(same).toEqual([]);
  });

  it("stays as far away as it can when the player's teams wear something near every color", () => {
    const mains = ["#d2cd91", "#7387cd", "#d71e46", "#50283c", "#376e73"];
    const worn = mains.map((primary) => ({ primary, secondary: "#ffffff" }));
    for (let i = 0; i < 50; i++) {
      const seed = `s${i}`;
      const teams = ["Erie", "Reno", "Waco"].map((city) => team(city, "Hoppers", seed));
      const all = [...worn, ...pickClubColors(teams, worn)];
      const distances = all.flatMap((a, j) =>
        all.slice(j + 1).map((b) => colorDistance(a.primary, b.primary)),
      );
      expect(Math.min(...distances)).toBeGreaterThan(0.1);
    }
  });

  it("always picks an accent that reads on the main color", () => {
    const all = Array.from({ length: 60 }, (_, i) => season(`c-${i}`, "mix", 8)).flat();
    expect(new Set(all.map(({ primary }) => primary)).size).toBeGreaterThan(20);
    for (const colors of all) expect(contrast(colors)).toBeGreaterThan(2.2);
  });

  it.each([
    ["Albany", "Foxes", "#e35205"],
    ["Pickle", "Jugglers", "#00843d"],
    ["Donut", "Stompers", "#e45c96"],
    ["Noodle", "Foxes", "#e35205"],
    ["Reno", "Rockets 2", "#c8102e"],
  ])("dresses the %s %s to match the name", (city, nickname, primary) => {
    expect(pickClubColors([team(city, nickname)])[0].primary).toBe(primary);
  });

  it("keeps a color for the team whose name suggests it, wherever that team is in the list", () => {
    const others = Array.from({ length: 7 }, (_, i) => team(`City ${i}`, "Hoppers"));
    const colors = pickClubColors([...others, team("Albany", "Foxes")]);
    expect(colors[7]).toEqual({ primary: "#e35205", secondary: "#1d1d1f" });
  });

  it("gives everybody their first suggestion before anybody's second", () => {
    const yellow = "#ffd700";
    const [noodles, bananas] = pickClubColors([
      team("Noodle", "Hoppers"),
      team("Banana", "Hoppers"),
    ]);
    expect(bananas.primary).toBe(yellow);
    expect(noodles.primary).toBe("#c25a12");
  });

  it("moves on when another team already wears the color the name suggests", () => {
    const orange = { primary: "#e35205", secondary: "#1d1d1f" };
    const [{ primary }] = pickClubColors([team("Albany", "Foxes")], [orange]);
    expect(colorsLookAlike(primary, orange.primary)).toBe(false);
  });

  it("gives the same colors for the same season seed, and others for another", () => {
    const pick = (seed: string) => pickClubColors([team("Erie", "Hoppers", seed)])[0];
    expect(pick("a")).toEqual(pick("a"));
    const seeds = Array.from({ length: 20 }, (_, i) => pick(`${i}`).primary);
    expect(new Set(seeds).size).toBeGreaterThan(5);
  });

  it("still answers when every pair is taken", () => {
    const teams = Array.from({ length: 90 }, (_, i) => team(`City ${i}`, "Hoppers"));
    expect(pickClubColors(teams).filter(Boolean)).toHaveLength(90);
  });
});
