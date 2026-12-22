/**
 * 200 seeds must keep giving the same teams, schedules, pitcher rest, standings and stats, byte for
 * byte, while that code moves between folders and packages.
 *
 * recordedLeagues.txt has one short hash per seed and part, so a failure names the part that
 * changed. recordedLeagues.sample.txt has one league in full, to read what changed.
 *
 * A move must not touch these files. If you meant to change a rule, record again with
 *   yarn vitest run src/test/safetyNet/recorded -u
 * and say in the pull request which parts changed and why.
 *
 * Scores and game logs are made up from the seed here, so game engine changes don't matter.
 */
import { computePitcherGameStats } from "@feat/careerStats/utils/computePitcherGameStats";
import type { PitcherLogEntry, PlayLogEntry, StrikeoutEntry } from "@feat/gameplay/context/index";
import {
  type AutogenParity,
  type AutogenTheme,
  type GeneratedLeagueTeam,
  generateLeagueTeams,
} from "@feat/league/autogen/generateLeagueTeams";
import { generateSchedule } from "@feat/league/schedule/generateSchedule";
import { selectPitchers } from "@feat/league/sim/aiRotationPolicy";
import { computePitcherFatigueUpdates } from "@feat/league/sim/updatePitcherFatigue";
import type { SeasonGameRecord, SeasonPlayerStateRecord } from "@feat/league/storage/types";
import { deriveStandings } from "@feat/league/utils/deriveStandings";
import { Hit } from "@shared/constants/hitTypes";
import { computeBattingStatsFromLogs } from "@shared/utils/stats/computeBattingStatsFromLogs";
import { createHash } from "crypto";
import path from "path";
import { expect, it } from "vitest";

const SEEDS = 200;
const THEMES: AutogenTheme[] = ["classic", "scifi", "whimsical", "mix"];
const PARITIES: AutogenParity[] = ["balanced", "mixed", "random"];
const TEAM_COUNTS = [8, 4, 5, 6, 10];
const SERIES_LENGTH = 2;
const RULESET_VERSION = 1;
const HITS = [Hit.Single, Hit.Double, Hit.Triple, Hit.Homerun, Hit.Walk];

type ScheduledGame = ReturnType<typeof generateSchedule>["games"][number];
type Dice = (sides: number) => number;

const sha256 = (text: string): Buffer => createHash("sha256").update(text).digest();

/** Repeatable dice that share no code with the game. */
function makeDice(seed: string): Dice {
  let rolls = 0;
  return (sides) => sha256(`${seed}:${rolls++}`).readUInt32BE(0) % sides;
}

const seasonTeamId = (team: GeneratedLeagueTeam): string => `st_${team.id}`;

function playSeason(teams: GeneratedLeagueTeam[], games: ScheduledGame[], dice: Dice) {
  const rosters = Object.fromEntries(
    teams.map((team) => [seasonTeamId(team), { pitchers: team.roster.pitchers }]),
  );
  const states = new Map<string, SeasonPlayerStateRecord[]>(
    teams.map((team) => [
      seasonTeamId(team),
      team.roster.pitchers.map((pitcher) => ({
        id: `${seasonTeamId(team)}:${pitcher.id}`,
        seasonId: "s_recorded",
        seasonTeamId: seasonTeamId(team),
        playerId: pitcher.id,
        pitcherDaysRest: 3,
        pitcherAvailability: 1,
        pitcherStartsThisSeason: 0,
      })),
    ]),
  );
  const pick = (id: string) =>
    selectPitchers({
      seasonTeamId: id,
      rosterSnapshot: rosters[id],
      playerStates: states.get(id)!,
      rulesetVersion: RULESET_VERSION,
    });

  const rest: unknown[] = [];
  const completed: SeasonGameRecord[] = [];
  for (const game of games) {
    const home = pick(game.homeSeasonTeamId);
    const away = pick(game.awaySeasonTeamId);
    const boxscore = { homeScore: dice(9), awayScore: dice(9) };
    // Like the app: in a tie, the away team counts as the winner here.
    const homeWon = boxscore.homeScore > boxscore.awayScore;
    const [winner, loser] = homeWon ? [home, away] : [away, home];
    const patches = computePitcherFatigueUpdates({
      seasonId: game.seasonId,
      rulesetVersion: RULESET_VERSION,
      winnerSeasonTeamId: homeWon ? game.homeSeasonTeamId : game.awaySeasonTeamId,
      loserSeasonTeamId: homeWon ? game.awaySeasonTeamId : game.homeSeasonTeamId,
      winnerStartingPitcherId: winner.startingPitcherId ?? "",
      loserStartingPitcherId: loser.startingPitcherId ?? "",
      winnerRelieverId: winner.relieverId ?? "",
      loserRelieverId: loser.relieverId ?? "",
      allPlayerStates: [game.homeSeasonTeamId, game.awaySeasonTeamId].flatMap(
        (id) => states.get(id)!,
      ),
      rosterSnapshotBySeasonTeamId: rosters,
    });
    const patchById = new Map(patches.map((patch) => [patch.id, patch]));
    for (const id of [game.homeSeasonTeamId, game.awaySeasonTeamId]) {
      states.set(
        id,
        states.get(id)!.map((state) => ({ ...state, ...patchById.get(state.id) })),
      );
    }
    rest.push({ home, away, patches });
    completed.push({
      ...game,
      status: "completed",
      boxscore,
      completedAt: 0,
      claimedBy: null,
    });
  }
  return { rest, standings: deriveStandings(completed, teams.map(seasonTeamId)) };
}

function pitcherAppearance(
  teamIdx: 0 | 1,
  pitcherId: string,
  order: number,
  dice: Dice,
): PitcherLogEntry {
  return {
    teamIdx,
    pitcherId,
    inningEntered: 1 + order * 2,
    halfEntered: teamIdx === 0 ? 1 : 0,
    scoreOnEntry: order === 0 ? [0, 0] : [dice(6), dice(6)],
    outsPitched: dice(10),
    battersFaced: dice(20),
    pitchesThrown: dice(60),
    hitsAllowed: dice(6),
    walksAllowed: dice(4),
    strikeoutsRecorded: dice(6),
    runsAllowed: dice(4),
    homersAllowed: dice(2),
  };
}

/** The box score of a made-up game between the first two teams. */
function boxScore([away, home]: GeneratedLeagueTeam[], dice: Dice): unknown {
  const sides = [away, home];
  const batter = (team: 0 | 1) => {
    const slot = dice(9);
    return { team, batterNum: slot + 1, playerId: sides[team].roster.lineup[slot].id };
  };
  const list = <T>(length: number, make: (team: 0 | 1) => T): T[] =>
    Array.from({ length }, () => make(dice(2) as 0 | 1));

  const plays = list(
    30,
    (team): PlayLogEntry => ({
      ...batter(team),
      inning: 1 + dice(9),
      half: team,
      event: HITS[dice(HITS.length)],
      runs: 0,
      rbi: dice(3),
    }),
  );
  const strikeouts = list(15, (team): StrikeoutEntry => batter(team));
  const flyOuts = list(
    30,
    (team): StrikeoutEntry => ({
      ...batter(team),
      ...(dice(5) === 0 && { isSacFly: true, rbi: 1 }),
    }),
  );
  const pitchers = ([0, 1] as const).map((team) =>
    sides[team].roster.pitchers
      .slice(0, 5)
      .map(({ id }, order) => pitcherAppearance(team, id, order, dice)),
  ) as [PitcherLogEntry[], PitcherLogEntry[]];

  return {
    batting: ([0, 1] as const).map((team) =>
      computeBattingStatsFromLogs(team, plays, strikeouts, [...strikeouts, ...flyOuts]),
    ),
    pitching: computePitcherGameStats(pitchers, [dice(9), dice(9)]),
  };
}

function makeLeague(index: number) {
  const seed = `recorded-${index}`;
  const dice = makeDice(seed);
  const teams = generateLeagueTeams({
    count: TEAM_COUNTS[index % TEAM_COUNTS.length],
    theme: THEMES[index % THEMES.length],
    parity: PARITIES[index % PARITIES.length],
    masterSeed: seed,
    autogenSubSeed: `${seed}:teams`,
    rosterMinimums: { lineup: 9, bench: 3, startingPitchers: 5, reliefPitchers: 3 },
  });
  const meetings = 1 + (Math.floor(index / THEMES.length) % 2);
  const { games } = generateSchedule({
    masterSeed: seed,
    teamIds: teams.map((team) => team.id),
    gamesPerTeam: (teams.length - 1) * SERIES_LENGTH * meetings,
    seriesLength: SERIES_LENGTH,
    seasonId: "s_recorded",
    seasonTeamIdByCustomTeamId: Object.fromEntries(
      teams.map((team) => [team.id, seasonTeamId(team)]),
    ),
  });
  return {
    teams,
    // Each game gets a random id, which isn't part of the schedule.
    schedule: games.map(({ id: _random, ...game }) => game),
    ...playSeason(teams, games, dice),
    stats: boxScore(teams, dice),
  };
}

const shortHash = (value: unknown): string =>
  sha256(JSON.stringify(value)).toString("hex").slice(0, 12);

it(`gives the same leagues for ${SEEDS} seeds`, async () => {
  const lines = Array.from({ length: SEEDS }, (_, index) => {
    const parts = Object.entries(makeLeague(index));
    return [index, ...parts.map(([part, value]) => `${part}=${shortHash(value)}`)].join(" ");
  });
  await expect(`${lines.join("\n")}\n`).toMatchFileSnapshot(
    path.join(__dirname, "recordedLeagues.txt"),
  );
}, 60_000);

it("gives the same league in full for one seed", async () => {
  const smallest = TEAM_COUNTS.indexOf(4);
  await expect(`${JSON.stringify(makeLeague(smallest), null, 1)}\n`).toMatchFileSnapshot(
    path.join(__dirname, "recordedLeagues.sample.txt"),
  );
});
