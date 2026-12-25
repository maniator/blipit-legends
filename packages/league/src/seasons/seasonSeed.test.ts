import { describe, expect, it } from "vitest";

import { fnv1a } from "../base";
import { generateSchedule } from "./generateSchedule";
import { type PlayoffRound } from "./playoffGames";
import { CURRENT_RULESET_VERSION } from "./rulesetVersion";
import { dealSeasonTeamIds, playoffGameSeed, scheduledGameSeed, seasonKeyOf } from "./seasonSeed";

const MASTER_SEEDS = ["m", "", "k3x9", "7:0", "MY SEASON"];
const ROUNDS: PlayoffRound[] = ["semi1", "semi2", "final"];

/** More places than any season has: 2 leagues, 162 rounds, 8 series a round, 7 games a series. */
const EVERY_REGULAR_PLACE = [0, 1].flatMap((league) =>
  Array.from({ length: 162 }, (_, round) => round).flatMap((round) =>
    Array.from({ length: 8 }, (_, matchup) => matchup).flatMap((matchup) =>
      Array.from({ length: 7 }, (_, gameInSeries) => ({ league, round, matchup, gameInSeries })),
    ),
  ),
);
const EVERY_PLAYOFF_PLACE = ROUNDS.flatMap((round) =>
  Array.from({ length: 7 }, (_, i) => ({ round, number: i + 1 })),
);

describe("the seeds of a season", () => {
  it("stay what they are: seasons already saved were made with them", () => {
    const place = { league: 0, round: 0, matchup: 0, gameInSeries: 0 };
    expect([
      scheduledGameSeed(place, "m"),
      scheduledGameSeed({ ...place, gameInSeries: 1 }, "m"),
      scheduledGameSeed({ ...place, matchup: 1 }, "m"),
      scheduledGameSeed({ ...place, round: 1 }, "m"),
      scheduledGameSeed({ ...place, league: 1 }, "m"),
      scheduledGameSeed(place, "another"),
      playoffGameSeed({ round: "semi1", number: 1 }, "m"),
      playoffGameSeed({ round: "final", number: 1 }, "m"),
      playoffGameSeed({ round: "final", number: 2 }, "m"),
    ]).toMatchInlineSnapshot(`
      [
        "1892o1a",
        "e4qmd1",
        "wjx0ld",
        "1kbgcnp",
        "1mf6r41",
        "kgltuu",
        "1hcjtq2",
        "xr3o7v",
        "1ujgmpe",
      ]
    `);
  });

  it("differ between all the games of a season, playoffs included", () => {
    for (const masterSeed of MASTER_SEEDS) {
      const seeds = [
        ...EVERY_REGULAR_PLACE.map((place) => scheduledGameSeed(place, masterSeed)),
        ...EVERY_PLAYOFF_PLACE.map((game) => playoffGameSeed(game, masterSeed)),
      ];
      expect(new Set(seeds).size).toBe(seeds.length);
    }
  });

  it("differ in every place when the season's seed does", () => {
    const seedsOf = (masterSeed: string) =>
      EVERY_REGULAR_PLACE.map((place) => scheduledGameSeed(place, masterSeed));
    const other = seedsOf("n");
    expect(seedsOf("m").filter((seed, i) => seed === other[i])).toEqual([]);
  });
});

describe("seasonKeyOf", () => {
  it("is the season's seed, or its ID in seasons from before", () => {
    const season = { id: "s_1", masterSeed: "m" };
    expect(seasonKeyOf({ ...season, rulesetVersion: CURRENT_RULESET_VERSION })).toBe("m");
    expect(seasonKeyOf({ ...season, rulesetVersion: 5 })).toBe("s_1");
  });
});

describe("dealSeasonTeamIds", () => {
  /** The teams by the order of their IDs, which is how the last tie-break puts them. */
  const coin = (ids: string[], masterSeed: string) => {
    const dealt = dealSeasonTeamIds(ids, masterSeed);
    return dealt.toSorted().map((id) => dealt.indexOf(id));
  };

  it("lets the seed decide the last tie-break, not the random IDs", () => {
    const ids = ["st_d", "st_a", "st_c", "st_b", "st_f", "st_e"];
    const others = ["st_9", "st_x", "st_Q", "st_q", "st_0", "st__"];
    expect(coin(others, "m")).toEqual(coin(ids, "m"));
    expect(dealSeasonTeamIds(ids, "m").toSorted()).toEqual(ids.toSorted());
  });

  it("favours no team over many seeds", () => {
    const firsts = Array.from({ length: 4000 }, (_, seed) => coin(["a", "b", "c", "d"], `${seed}`));
    for (const team of [0, 1, 2, 3]) {
      const wins = firsts.filter(([first]) => first === team).length;
      expect(wins / firsts.length).toBeCloseTo(0.25, 1);
    }
  });
});

describe("a schedule from the season's seed", () => {
  const TEAMS = ["Ants", "Bees", "Cats", "Dogs", "Elks", "Foxes", "Goats", "Hens"];

  /** The same teams under other random IDs, as when a season is set up on another device. */
  const makeSchedule = ({
    ids = (team: string) => team,
    seasonId = "s_1",
    ...rest
  }: {
    ids?: (team: string) => string;
    seasonId?: string;
    masterSeed?: string;
    leagueIndex?: number;
    gamesPerTeam?: number;
  } = {}) => {
    const { games } = generateSchedule({
      masterSeed: "m",
      leagueIndex: 0,
      gamesPerTeam: 14,
      ...rest,
      rulesetVersion: CURRENT_RULESET_VERSION,
      seasonId,
      seriesLength: 2,
      teamIds: TEAMS.map(ids),
      seasonTeamIdByCustomTeamId: Object.fromEntries(TEAMS.map((team) => [ids(team), team])),
      newGameId: () => `sg_${ids("game")}`,
    });
    return games.map((game) => ({
      day: game.gameDay,
      teams: `${game.awaySeasonTeamId} at ${game.homeSeasonTeamId}`,
      seed: game.derivedSeed,
    }));
  };
  const seedsOf = (games: { seed: string }[]) => games.map(({ seed }) => seed);

  it("is the same whatever the season and the teams have for IDs", () => {
    const otherIds = (text: string) => `ct_${fnv1a(text)}`;
    // They would come in another order if they were sorted.
    expect(TEAMS.map(otherIds).toSorted()).not.toEqual(TEAMS.map(otherIds));
    expect(makeSchedule({ ids: otherIds, seasonId: "s_2" })).toEqual(makeSchedule());
  });

  it("is another one with another seed, and in the other league", () => {
    const first = makeSchedule();
    for (const other of [makeSchedule({ masterSeed: "n" }), makeSchedule({ leagueIndex: 1 })]) {
      expect(other.map(({ teams }) => teams)).not.toEqual(first.map(({ teams }) => teams));
      expect(seedsOf(other).filter((seed) => seedsOf(first).includes(seed))).toEqual([]);
    }
  });

  it("keeps the seed of every game when more games come after it", () => {
    const short = seedsOf(makeSchedule());
    const long = seedsOf(makeSchedule({ gamesPerTeam: 28 }));
    expect(long).toHaveLength(2 * short.length);
    expect(long.slice(0, short.length)).toEqual(short);
  });
});
