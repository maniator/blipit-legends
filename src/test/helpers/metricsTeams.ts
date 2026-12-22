/** The custom teams from `e2e/fixtures/metrics-teams.json`, ready for `simulateGame`. */
import { customTeamToPlayerOverrides } from "@feat/customTeams/adapters/customTeamAdapter";
import { readFileSync } from "fs";
import { join } from "path";

import type { TeamWithRoster } from "@storage/types";

import type { SimulateGameOptions } from "./simulateGame";

const FIXTURE_PATH = join(process.cwd(), "e2e/fixtures/metrics-teams.json");

export const loadMetricsTeams = (): TeamWithRoster[] =>
  (JSON.parse(readFileSync(FIXTURE_PATH, "utf-8")) as { payload: { teams: TeamWithRoster[] } })
    .payload.teams;

const pitcherRolesOf = (team: TeamWithRoster): Record<string, string> =>
  Object.fromEntries(
    team.roster.pitchers.flatMap((p) => (p.pitchingRole ? [[p.id, p.pitchingRole]] : [])),
  );

const idsOf = (players: Array<{ id: string }> = []): string[] => players.map((p) => p.id);

/** Builds the setup half of `SimulateGameOptions` for two custom teams. */
export const customMatchup = (
  away: TeamWithRoster,
  home: TeamWithRoster,
): Pick<SimulateGameOptions, "teams" | "setup" | "pitcherRoles"> => ({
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
export const metricsMatchup = (
  game: number,
): Pick<SimulateGameOptions, "teams" | "setup" | "pitcherRoles"> => {
  const teams = loadMetricsTeams();
  const away = game % teams.length;
  const gap = 1 + (Math.floor(game / teams.length) % (teams.length - 1));
  return customMatchup(teams[away], teams[(away + gap) % teams.length]);
};
