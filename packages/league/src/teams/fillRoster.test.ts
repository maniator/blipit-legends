import { describe, expect, it } from "vitest";

import { fillRoster } from "./fillRoster";
import { generateDefaultCustomTeamDraft } from "./generateDefaultTeam";
import { FULL_ROSTER, generateLeagueTeams } from "./generateLeagueTeams";
import { countMissing, hasBackupCatcher, missingPlayers, rosterSize } from "./missingPlayers";
import type { TeamPlayer, TeamRoster } from "./types";

const oldLeagueTeams = (seed: string) =>
  generateLeagueTeams({
    ...{ count: 8, theme: "mix", parity: "random", masterSeed: seed, autogenSubSeed: "old" },
    rosterMinimums: { lineup: 9, bench: 3, startingPitchers: 5, reliefPitchers: 3 },
  }).map(({ roster }) => roster);

let made = 0;
const fill = (roster: TeamRoster, seed = 7) =>
  fillRoster(roster, { seed, newPlayerId: () => `new_${++made}` });

const everyone = ({ lineup, bench = [], pitchers }: TeamRoster) => [
  ...lineup,
  ...bench,
  ...pitchers,
];
const roles = (roster: TeamRoster) => {
  const of = (role: string) => roster.pitchers.filter((p) => p.pitchingRole === role).length;
  return { starters: of("SP"), relievers: roster.pitchers.length - of("SP") };
};
/** What the team editor made before: one starter, four relievers and any four on the bench. */
const oldCustomTeam = (bench: string[]): TeamRoster => {
  const [roster] = oldLeagueTeams("custom");
  const { lineup, pitchers } = roster;
  const [starter, ...others] = [pitchers[0], ...pitchers.slice(5), pitchers[1]];
  return {
    ...roster,
    bench: bench.map((position, i) => ({ ...lineup[i], id: `b${i}`, name: `Sub ${i}`, position })),
    pitchers: [starter, ...others.map((p) => ({ ...p, pitchingRole: "RP" }) as TeamPlayer)],
  };
};

describe("fillRoster", () => {
  it("fills teams of 20 to 26 and changes nobody who was there", () => {
    for (let seed = 0; seed < 50; seed++) {
      for (const before of oldLeagueTeams(`fill-${seed}`)) {
        const after = fill(before, seed);
        expect(rosterSize(after)).toBe(26);
        expect(after.lineup).toEqual(before.lineup);
        expect(after.bench!.slice(0, 3)).toEqual(before.bench);
        expect(after.pitchers.slice(0, 8)).toEqual(before.pitchers);
        expect(roles(after)).toEqual({ starters: 5, relievers: 8 });
        const names = everyone(after).map(({ name }) => name.toLowerCase());
        expect(new Set(names).size).toBe(26);
        expect(new Set(everyone(after).map(({ id }) => id)).size).toBe(26);
      }
    }
  });

  it("finds a backup catcher also when the bench is full", () => {
    const before = oldCustomTeam(["3B", "1B", "LF", "SS"]);
    expect(hasBackupCatcher(before)).toBe(false);
    const after = fill(before);
    expect(after.bench!.map(({ position }) => position)).toEqual(["3B", "1B", "LF", "SS", "C"]);
    expect(roles(after)).toEqual({ starters: 5, relievers: 7 });
    expect(rosterSize(after)).toBe(26);
  });

  it("gives a team with a catcher on the bench eight relievers instead", () => {
    expect(roles(fill(oldCustomTeam(["C", "1B", "LF", "SS"])))).toEqual({
      starters: 5,
      relievers: 8,
    });
  });

  it("makes a team of nine and one pitcher whole", () => {
    const whole = oldCustomTeam([]);
    const after = fill({ ...whole, bench: undefined, pitchers: whole.pitchers.slice(0, 1) });
    expect(after.bench!.map(({ position }) => position)).toEqual(["C", "SS", "CF", "1B"]);
    expect(roles(after)).toEqual({ starters: 5, relievers: 8 });
  });

  it("finds nine for the lineup of a team that can't play", () => {
    const whole = oldCustomTeam(["C", "1B", "LF", "SS"]);
    const after = fill({ ...whole, lineup: whole.lineup.slice(2), pitchers: [] });
    expect(new Set(after.lineup.map(({ position }) => position)).size).toBe(9);
    expect(after.lineup.slice(0, 7)).toEqual(whole.lineup.slice(2));
    expect(rosterSize(after)).toBe(26);
  });

  it("adds nobody to a full team, whatever its shape", () => {
    const full = generateLeagueTeams({
      ...{ count: 1, theme: "mix", parity: "mixed", masterSeed: "full", autogenSubSeed: "s" },
      version: 5,
      rosterMinimums: FULL_ROSTER,
    })[0].roster;
    expect(fill(full)).toEqual(full);
    const manyBats = { ...full, bench: Array.from({ length: 17 }, () => full.bench![1]) };
    expect(countMissing(missingPlayers(manyBats))).toBe(0);
  });

  it("gives the same newcomers for the same seed, but for their ids", () => {
    const [team] = oldLeagueTeams("same");
    const names = (roster: TeamRoster) => everyone(roster).map(({ name }) => name);
    expect(names(fill(team, 3))).toEqual(names(fill(team, 3)));
    expect(names(fill(team, 3))).not.toEqual(names(fill(team, 4)));
  });

  it("looks for another name when a generated player has a teammate's", () => {
    const [team] = oldLeagueTeams("names");
    const taken = generateDefaultCustomTeamDraft(7).roster.pitchers;
    const pitchers = team.pitchers.map((p, i) => ({ ...p, name: taken[i + 5].name }));
    const after = fill({ ...team, pitchers });
    expect(rosterSize(after)).toBe(26);
    expect(new Set(everyone(after).map(({ name }) => name)).size).toBe(26);
  });

  it("goes by the position of a pitcher from before there were roles", () => {
    const old = oldCustomTeam([]);
    const pitchers = old.pitchers.map((p, i) => ({
      ...p,
      pitchingRole: undefined,
      position: i < 2 ? "SP" : "RP",
    })) as TeamPlayer[];
    const { pitchers: missing } = missingPlayers({ ...old, pitchers });
    expect(missing.filter((role) => role === "SP")).toHaveLength(3);
  });
});
