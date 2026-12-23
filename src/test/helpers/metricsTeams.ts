/** The custom teams from `e2e/fixtures/metrics-teams.json`, ready for a game. */
import { customTeamToPlayerOverrides } from "@feat/customTeams/adapters/customTeamAdapter";
import { readFileSync } from "fs";
import { join } from "path";

import type { TeamWithRoster } from "@storage/types";

const FIXTURE_PATH = join(process.cwd(), "e2e/fixtures/metrics-teams.json");

type SideOverrides = ReturnType<typeof customTeamToPlayerOverrides>;

export interface Matchup {
  teams: [string, string];
  setup: {
    teams: [string, string];
    teamLabels: [string, string];
    playerOverrides: [SideOverrides, SideOverrides];
    lineupOrder: [string[], string[]];
    rosterBench: [string[], string[]];
    rosterPitchers: [string[], string[]];
  };
  pitcherRoles: [Record<string, string>, Record<string, string>];
}

export const loadMetricsTeams = (): TeamWithRoster[] =>
  (JSON.parse(readFileSync(FIXTURE_PATH, "utf-8")) as { payload: { teams: TeamWithRoster[] } })
    .payload.teams;

const pitcherRolesOf = (team: TeamWithRoster): Record<string, string> =>
  Object.fromEntries(
    team.roster.pitchers.flatMap((p) => (p.pitchingRole ? [[p.id, p.pitchingRole]] : [])),
  );

const idsOf = (players: Array<{ id: string }> = []): string[] => players.map((p) => p.id);

/** Builds the teams, their names and their pitcher roles for two custom teams. */
export const customMatchup = (away: TeamWithRoster, home: TeamWithRoster): Matchup => ({
  teams: [away.id, home.id],
  setup: {
    teams: [away.id, home.id],
    teamLabels: [away.name, home.name],
    playerOverrides: [customTeamToPlayerOverrides(away), customTeamToPlayerOverrides(home)],
    lineupOrder: [idsOf(away.roster.lineup), idsOf(home.roster.lineup)],
    rosterBench: [idsOf(away.roster.bench), idsOf(home.roster.bench)],
    rosterPitchers: [idsOf(away.roster.pitchers), idsOf(home.roster.pitchers)],
  },
  pitcherRoles: [pitcherRolesOf(away), pitcherRolesOf(home)],
});

/** A different pairing of the fixture teams for each game, every pairing in turn. */
export const metricsMatchup = (game: number): Matchup => {
  const teams = loadMetricsTeams();
  const away = game % teams.length;
  const gap = 1 + (Math.floor(game / teams.length) % (teams.length - 1));
  return customMatchup(teams[away], teams[(away + gap) % teams.length]);
};
