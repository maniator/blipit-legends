import { demoRoster } from "@feat/customTeams/generation/demoRoster";
import { DEMO_TEAMS } from "@feat/customTeams/generation/demoTeams";
import { describe, expect, it } from "vitest";

import { needsText, shortRostersText } from "./shortRostersText";

const { lineup, bench, pitchers } = demoRoster(DEMO_TEAMS[0]);
const team = (name: string, roster = { lineup, bench, pitchers }) => ({
  ...{ id: name, name, updatedAt: "" },
  roster: { schemaVersion: 1, ...roster },
});
const full = (name = "Full") => team(name);
/** Four pitchers, so the bullpen is short. */
const tired = (name = "Tired") => team(name, { lineup, bench, pitchers: pitchers.slice(0, 4) });
/** All thirteen pitchers and no bench. */
const benchless = (name = "Benchless") => team(name, { lineup, bench: [], pitchers });
const without = (name: string) => team(name, { lineup: lineup.slice(0, 5), bench: [], pitchers });

const many = <T>(count: number, make: () => T): T[] => Array.from({ length: count }, make);
const ASKS = "Want to call some up before Opening Day?";

describe("shortRostersText", () => {
  it.each([
    [
      "some of the teams",
      [...many(6, tired), ...many(2, full)],
      "6 of your 8 teams have fewer than 26 players, so their pitchers will tire quickly.",
    ],
    [
      "one of the teams",
      [tired(), full()],
      "1 of your 2 teams has fewer than 26 players, so its pitchers will tire quickly.",
    ],
    [
      "every team",
      many(8, tired),
      "All 8 of your teams have fewer than 26 players, so their pitchers will tire quickly.",
    ],
    [
      "the only team",
      [tired()],
      "Your team has fewer than 26 players, so its pitchers will tire quickly.",
    ],
    [
      "teams with a full bullpen",
      [benchless(), full()],
      "1 of your 2 teams has fewer than 26 players.",
    ],
    [
      "teams of both kinds",
      [benchless(), tired(), full()],
      "2 of your 3 teams have fewer than 26 players, so some of their pitchers will tire quickly.",
    ],
  ])("counts %s", (_, teams, text) => {
    expect(shortRostersText(teams)).toEqual([`${text} ${ASKS}`]);
  });

  it("names the teams that can't play at all", () => {
    expect(shortRostersText([without("Otters"), without("Reno Bears"), full()])).toEqual([
      "2 of your 3 teams have fewer than 26 players.",
      `Otters and Reno Bears can’t play yet: a team needs nine hitters and a pitcher. ${ASKS}`,
    ]);
  });
});

it("says what one team needs", () => {
  expect(needsText(full())).toBeNull();
  expect(needsText(tired())).toBe("9 players short");
  expect(needsText(benchless())).toBe("4 players short, no backup catcher");
  expect(needsText(without("Otters"))).toBe("8 players short, no backup catcher. Can’t play yet");
});
