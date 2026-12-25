import { describe, expect, it } from "vitest";

import { generateDefaultCustomTeamDraft } from "./generateDefaultTeam";
import { generateLeagueTeams } from "./generateLeagueTeams";
import { FAMOUS_NAMES, FIRST_NAMES, LAST_NAMES } from "./nameConstants";
import { createPlayerNamer } from "./playerNames";
import { surnameOf } from "./teamStaff";

const SEEDS = Array.from({ length: 50 }, (_, i) => `names-${i}`);

const league = (seed: string, count: number): string[][] =>
  generateLeagueTeams({
    count,
    theme: "classic",
    parity: "mixed",
    masterSeed: seed,
    autogenSubSeed: "a",
    rosterMinimums: { lineup: 9, bench: 3, startingPitchers: 5, reliefPitchers: 3 },
  }).map(({ roster }) =>
    [...roster.lineup, ...(roster.bench ?? []), ...roster.pitchers].map(({ name }) => name),
  );

const mostShared = (names: string[]): number => {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return Math.max(...counts.values());
};

describe("player names", () => {
  it("are all different in the lists, and fit on a shirt", () => {
    for (const names of [FIRST_NAMES, LAST_NAMES]) expect(new Set(names).size).toBe(names.length);
    expect(LAST_NAMES.filter((name) => name.length > 9)).toEqual([]);
  });

  it.each([8, 16])("spread the last names evenly over a league of %i teams", (count) => {
    for (const seed of SEEDS) {
      const teams = league(seed, count);
      const everyone = teams.flat();
      expect(new Set(everyone).size).toBe(everyone.length);
      for (const team of teams) expect(mostShared(team.map(surnameOf))).toBe(1);
      const lastNames = everyone.map(surnameOf);
      expect(new Set(lastNames.slice(0, LAST_NAMES.length)).size).toBe(LAST_NAMES.length);
      expect(mostShared(lastNames)).toBe(Math.ceil(everyone.length / LAST_NAMES.length));
    }
  });

  it("give a single generated team no last name twice", () => {
    for (const seed of SEEDS) {
      const { lineup, bench, pitchers } = generateDefaultCustomTeamDraft(seed).roster;
      const team = [...lineup, ...bench, ...pitchers].map(({ name }) => surnameOf(name));
      expect(mostShared(team)).toBe(1);
    }
  });

  it("are the same for the same seed, and others for another", () => {
    const team = (seed: string) => Array.from({ length: 20 }, createPlayerNamer(seed).startTeam());
    expect(team("a")).toEqual(team("a"));
    expect(team("a")).not.toEqual(team("b"));
  });

  it("are never doubled, like Hunter Hunter or Adam Adams, or those of somebody famous", () => {
    const everyone = Array.from({ length: 300 }, (_, i) => {
      const namer = createPlayerNamer(`odd-${i}`);
      return Array.from({ length: 8 }, () => Array.from({ length: 20 }, namer.startTeam())).flat(2);
    }).flat();
    const doubled = everyone.filter((name) => {
      const [first, last] = name.split(" ");
      return last.startsWith(first);
    });
    expect(doubled).toEqual([]);
    expect(everyone.filter((name) => FAMOUS_NAMES.has(name))).toEqual([]);
  });

  it("keep coming when a team has more players than there are last names", () => {
    const next = createPlayerNamer("huge").startTeam();
    const names = Array.from({ length: LAST_NAMES.length + 5 }, next);
    expect(new Set(names).size).toBe(names.length);
  });
});
