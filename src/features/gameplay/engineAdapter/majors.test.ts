import { outOfRange, seasonTable, SeasonTally } from "@blipit/engine/testing";
import { playerLooks } from "@blipit/league";
import { generateLeagueTeams } from "@feat/league/autogen/generateLeagueTeams";
import { expect, it } from "vitest";

import type { TeamWithRoster } from "@storage/types";
import { customMatchup } from "@test/helpers/metricsTeams";
import { startNewEngineGame } from "@test/helpers/newEngine";

/** `ENGINE_GAMES=1600` measures closely and prints the table. */
const GAMES = Number(process.env.ENGINE_GAMES ?? 60);

const leagueTeams = (league: number): TeamWithRoster[] => {
  const teams = generateLeagueTeams({
    ...{ count: 8, theme: "whimsical", parity: "balanced" },
    ...{ masterSeed: `majors-${league}`, autogenSubSeed: "teams" },
    rosterMinimums: { lineup: 9, bench: 4, startingPitchers: 5, reliefPitchers: 4 },
  }) as TeamWithRoster[];
  return teams.map((team) => {
    const { lineup, bench = [], pitchers } = team.roster;
    const looks = playerLooks(team.id, { hitters: [...lineup, ...bench], pitchers });
    const withLook = <T extends { id: string }>(player: T) => ({
      ...player,
      look: looks.get(player.id),
    });
    return {
      ...team,
      roster: {
        ...team.roster,
        lineup: lineup.map(withLook),
        bench: bench.map(withLook),
        pitchers: pitchers.map(withLook),
      },
    };
  });
};

it(
  "generated leagues play with the numbers of the majors",
  async () => {
    const tally = new SeasonTally();
    let teams = leagueTeams(0);
    for (let g = 0; g < GAMES; g++) {
      if (g % 40 === 0) teams = leagueTeams(g / 40);
      const day = Math.floor(g / 8);
      const [away, home] = [teams[g % 8], teams[(g + 1 + (day % 7)) % 8]].map((team) => {
        // The next of the five starters every day.
        const pitchers = [...team.roster.pitchers];
        const [starter] = pitchers.splice(day % 5, 1);
        return { ...team, roster: { ...team.roster, pitchers: [starter, ...pitchers] } };
      });
      const { setup, teams: sheets, pitcherRoles } = customMatchup(away, home);
      const game = startNewEngineGame(1 + g, { ...setup, teams: sheets, pitcherRoles }).session();
      tally.play(game.running.game.setup);
      if (g % 10 === 0) await new Promise((done) => setTimeout(done));
    }
    const league = tally.sum();
    if (GAMES >= 1000) process.stdout.write(`${seasonTable({ league })}\n`);
    expect(outOfRange(league, GAMES >= 1000 ? 1 : 3)).toEqual([]);
  },
  60_000 + GAMES * 3000,
);
