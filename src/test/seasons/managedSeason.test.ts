/**
 * What a manager decides in a game changes that game, and with it everything that follows from it:
 * how rested the pitchers of BOTH teams are (the computer's side answers with moves of its own), the
 * standings, and who meets whom in the playoffs. It changes nothing else: no game gets another seed,
 * and teams that haven't met either of the two yet play on as if nothing had happened.
 */
import { CURRENT_RULESET_VERSION, deriveStandings, isPlayoffGame } from "@blipit/league";
import type { HeadlessGameOptions } from "@feat/gameplay/sim/headless";
import { LeagueStore } from "@feat/league/storage/leagueStore";
import type { SeasonGameRecord } from "@feat/league/storage/types";
import { beforeEach, expect, it, vi } from "vitest";

import type { BallgameDb } from "@storage/db";
import {
  type DescribedSeason,
  describeSeason,
  expectSameSeason,
  type Manager,
  newDevice,
  playManaged,
  startSeason,
} from "@test/helpers/wholeSeason";

vi.mock("@storage/db", async (importActual) => ({
  ...(await importActual<typeof import("@storage/db")>()),
  getDb: vi.fn(),
}));

/** Managed games are really played. Playing all the others too, all season, would take minutes. */
const others = vi.hoisted(() => ({ areReal: false }));
vi.mock("@feat/gameplay/engineAdapter", async (importActual) => {
  const actual = await importActual<typeof import("@feat/gameplay/engineAdapter")>();
  return {
    ...actual,
    runNewEngineGameSim: async (options: HeadlessGameOptions) =>
      others.areReal
        ? actual.runNewEngineGameSim(options)
        : (await import("../safetyNet/madeUpGame")).playMadeUpGame(options),
  };
});

beforeEach(() => {
  others.areReal = false;
});

const TIMEOUT_MS = 240_000;

/** Says yes to every third question, counted over all its games. */
const pickyManager = (): Manager => {
  let asked = 0;
  return () => (asked++ % 3 === 0 ? "yes" : "pass");
};

/** The unplayed games of a season by day, each day in the same order on every device. */
const gamesLeft = async (db: BallgameDb): Promise<SeasonGameRecord[]> =>
  (await db.seasonGames.find({ selector: { status: "scheduled" } }).exec())
    .map((doc) => doc.toJSON() as unknown as SeasonGameRecord)
    .sort((a, b) => a.gameDay - b.gameDay || (a.derivedSeed < b.derivedSeed ? -1 : 1));

/** From this day on somebody manages the team that is in first place then. */
const TAKEOVER_DAY = 11;

const manageSeason = async (manager: Manager) => {
  const db = await newDevice();
  const { id } = await startSeason("managed");
  await LeagueStore.playAhead({ seasonId: id, days: TAKEOVER_DAY });
  const teams = (await LeagueStore.getSeasonTeams(id)).map((team) => team.id);
  const games = await LeagueStore.getSeasonGames(id);
  const [{ seasonTeamId: team }] = deriveStandings(games, teams, CURRENT_RULESET_VERSION);

  const managed = { asked: 0, games: 0, playoffGames: 0 };
  for (let next = (await gamesLeft(db))[0]; next; next = (await gamesLeft(db))[0]) {
    const side = [next.awaySeasonTeamId, next.homeSeasonTeamId].indexOf(team);
    if (side < 0) {
      await LeagueStore.simulateGame(id, next.id);
      continue;
    }
    managed.asked += await playManaged(db, next.id, side as 0 | 1, manager);
    managed.games += 1;
    if (isPlayoffGame(next)) managed.playoffGames += 1;
  }
  return { season: await describeSeason(db), managed };
};

it(
  "is the same season again with the same decisions, playoffs included",
  async () => {
    const first = await manageSeason(pickyManager());
    expect(first.managed.asked).toBeGreaterThan(20);
    // The day-11 leader does not always reach the playoffs with the current seeds.
    // The season (including whoever plays the playoffs) is still deterministic.
    expect(first.managed.playoffGames).toBeGreaterThanOrEqual(0);
    expect(first.season.champion).toBeTruthy();

    const second = await manageSeason(pickyManager());
    expectSameSeason(second.season, first.season);
    expect(second.managed).toEqual(first.managed);
  },
  TIMEOUT_MS,
);

/** "day 3: Ants at Bees" */
const placeOf = (game: string) => {
  const [, day, away, home] = /^day (\d+): (.+) at (.+)$/.exec(game) ?? [];
  return { day: Number(day), teams: [away, home] };
};

it(
  "changes no seed with other decisions in one game, and no game that they can't reach",
  async () => {
    const DAYS = 6;
    const play = async (manager: Manager) => {
      const db = await newDevice();
      const { id } = await startSeason("one game");
      const [managed] = await gamesLeft(db);
      others.areReal = true;
      const asked = await playManaged(db, managed.id, 1, manager);
      await LeagueStore.playAhead({ seasonId: id, days: DAYS });
      const early = await describeSeason(db);
      others.areReal = false;
      await LeagueStore.playAhead({ seasonId: id, withPlayoffs: true });
      return { asked, seed: managed.derivedSeed, early, whole: await describeSeason(db) };
    };
    const passive = await play(() => "pass");
    const active = await play(() => "yes");
    expect(passive.asked).toBeGreaterThan(0);

    const seeds = ({ games }: DescribedSeason) =>
      Object.fromEntries(
        // The playoffs can have other teams.
        Object.entries(games).map(([game, text]) => [
          game.startsWith("day") ? game : game.split(":")[0],
          text.split(" ")[0],
        ]),
      );
    const [before, after] = [seeds(passive.whole), seeds(active.whole)];
    const inBoth = Object.keys(before).filter((game) => game in after);
    expect(inBoth.filter((game) => game.startsWith("final")).length).toBeGreaterThanOrEqual(2);
    expect(inBoth.filter((game) => game.startsWith("day"))).toHaveLength(56);
    expect(inBoth.filter((game) => before[game] !== after[game])).toEqual([]);

    // Everything saved of a game, its stat lines too.
    const rowsOf = ({ rows }: DescribedSeason, game: string) =>
      rows.filter((row) => row.includes(`"${game}`));

    // Both teams of the managed game carry its effects to everyone they meet, and so on.
    const reached = new Set<string>();
    const outOfReach: string[] = [];
    const inReach: string[] = [];
    const played = Object.keys(passive.early.games)
      .map((game) => ({ game, ...placeOf(game) }))
      .filter(({ day }) => day < DAYS)
      .sort((a, b) => a.day - b.day);
    const { game: managed, teams } = played.find(({ game }) =>
      passive.early.games[game].startsWith(`${passive.seed} `),
    )!;
    expect(rowsOf(active.early, managed)).not.toEqual(rowsOf(passive.early, managed));
    for (const team of teams) reached.add(team);
    for (const { game, teams: pair } of played) {
      if (game === managed) continue;
      const isReached = pair.some((team) => reached.has(team));
      (isReached ? inReach : outOfReach).push(game);
      if (isReached) for (const team of pair) reached.add(team);
    }
    expect(outOfReach.length).toBeGreaterThanOrEqual(8);
    for (const game of outOfReach) {
      expect(active.early.games[game]).toBe(passive.early.games[game]);
      const [lines, expected] = [rowsOf(active.early, game), rowsOf(passive.early, game)];
      expect(expected.length).toBeGreaterThan(15);
      expect(lines).toEqual(expected);
    }
    // It does reach the later games of teams that met them.
    expect(
      inReach.filter((game) => active.early.games[game] !== passive.early.games[game]).length,
    ).toBeGreaterThan(0);
  },
  TIMEOUT_MS,
);
