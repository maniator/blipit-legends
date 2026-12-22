import { describe, expect, it } from "vitest";

import type { CompletedGameRecord } from "../stats";
import { type StoredGames, teamGames } from "./teamGames";
import type { SeasonGameRecord } from "./types";

const run = (id: string, rest: Partial<CompletedGameRecord> = {}) =>
  ({
    id,
    playedAt: 10,
    seed: `seed ${id}`,
    homeTeamId: "us",
    awayTeamId: "them",
    homeScore: 3,
    awayScore: 1,
    ...rest,
  }) as CompletedGameRecord;

const scheduled = (id: string, seasonId: string, rest: Partial<SeasonGameRecord> = {}) =>
  ({
    id,
    seasonId,
    gameDay: 0,
    homeSeasonTeamId: `us in ${seasonId}`,
    awaySeasonTeamId: `them in ${seasonId}`,
    status: "completed",
    boxscore: { homeScore: 3, awayScore: 1 },
    derivedSeed: `seed ${id}`,
    ...rest,
  }) as SeasonGameRecord;

const stored = (
  seasonIds: string[],
  seasonGames: SeasonGameRecord[],
  completedGames: CompletedGameRecord[],
): StoredGames => ({
  completedGames,
  seasonGames,
  seasons: seasonIds.map((id) => ({ id })),
  seasonTeams: seasonIds.map((seasonId) => ({
    id: `us in ${seasonId}`,
    seasonId,
    customTeamId: "us",
  })),
});

const kinds = (games: ReturnType<typeof teamGames>) => games.map(({ id, kind }) => [id, kind]);

describe("teamGames", () => {
  it("says what each game was for", () => {
    const games = teamGames(
      "us",
      stored(
        ["s_1"],
        [scheduled("sg_1", "s_1"), scheduled("s_1:final:1", "s_1", { gameDay: 9 })],
        [run("sg_1"), run("s_1:final:1", { playedAt: 11 }), run("game_1", { playedAt: 12 })],
      ),
    );
    expect(kinds(games)).toEqual([
      ["sg_1", "season"],
      ["s_1:final:1", "playoffs"],
      ["game_1", "exhibition"],
    ]);
    expect(games.map(({ seasonId, gameDay }) => [seasonId, gameDay])).toEqual([
      ["s_1", 0],
      ["s_1", 9],
      [null, null],
    ]);
  });

  it("keeps league games whose season isn't stored any more", () => {
    const games = teamGames("us", stored([], [], [run("sg_1"), run("s_1:final:1")]));
    expect(kinds(games).sort()).toEqual([
      ["s_1:final:1", "playoffs"],
      ["sg_1", "season"],
    ]);
  });

  it("counts a copy of a league game as an exhibition", () => {
    const copies = [run("copy:save_1:sg_1"), run("copy:save_2:s_1:final:1")];
    const games = teamGames("us", stored(["s_1"], [scheduled("sg_1", "s_1")], copies));
    expect(games.map(({ kind }) => kind).sort()).toEqual(["exhibition", "exhibition", "season"]);
  });

  it("knows a watched game of old by its seed and score", () => {
    const watched = run("game_old", { seed: "seed sg_1" });
    const [game, ...rest] = teamGames("us", stored(["s_1"], [scheduled("sg_1", "s_1")], [watched]));
    expect(game).toMatchObject({ id: "game_old", kind: "season", seasonId: "s_1" });
    expect(rest).toEqual([]);
  });

  it("counts a forfeit, which the history doesn't have", () => {
    const boxscore = { homeScore: 0, awayScore: 9, lineScore: [[], []] };
    const [game] = teamGames("us", stored(["s_1"], [scheduled("sg_1", "s_1", { boxscore })], []));
    expect(game).toMatchObject({ runsFor: 0, runsAgainst: 9, isForfeit: true });
  });

  it("leaves out a league game without a result, even when the history has it", () => {
    const open = scheduled("sg_1", "s_1", { status: "in_progress", boxscore: null });
    expect(teamGames("us", stored(["s_1"], [open], [run("sg_1")]))).toEqual([]);
  });

  it("counts the games of a season once when it was imported twice", () => {
    const copy = "s_1-imported-abc123";
    const games = teamGames(
      "us",
      stored(
        ["s_1", copy],
        [
          scheduled("sg_1", "s_1"),
          scheduled("sg_1-imported-abc123", copy, { derivedSeed: "seed sg_1" }),
          // Played on in the copy only.
          scheduled("sg_2-imported-abc123", copy, { derivedSeed: "seed sg_2" }),
        ],
        [run("sg_1")],
      ),
    );
    expect(games.map(({ seasonId }) => seasonId).sort()).toEqual(["s_1", copy]);
  });

  it("sees the score from the team's side, and who won and lost it", () => {
    const officialScore = { winnerId: "a", loserId: "b" };
    const away = scheduled("sg_1", "s_1", {
      homeSeasonTeamId: "them in s_1",
      awaySeasonTeamId: "us in s_1",
      boxscore: { homeScore: 5, awayScore: 2, officialScore },
    });
    const [game, exhibition] = teamGames(
      "us",
      stored(["s_1"], [away], [run("game_1", { homeTeamId: "them", awayTeamId: "us" })]),
    );
    expect(game).toMatchObject({ runsFor: 2, runsAgainst: 5, decision: officialScore });
    expect(exhibition).toMatchObject({ runsFor: 1, runsAgainst: 3, decision: null });
  });
});
