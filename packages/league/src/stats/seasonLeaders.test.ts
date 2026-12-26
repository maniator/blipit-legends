import { describe, expect, it } from "vitest";

import { LONGEST_SEASON, seasonLeaders } from "./seasonLeaders";
import type { BatterGameStatRecord, PitcherGameStatRecord } from "./types";

type Batting = Partial<BatterGameStatRecord["batting"]>;

const bat = (gameId: string, playerId: string, batting: Batting, teamId = "ct_a") =>
  ({
    gameId,
    playerId,
    teamId,
    nameAtGameTime: `Name ${playerId}`,
    batting: { atBats: 0, hits: 0, walks: 0, rbi: 0, homers: 0, sacFlies: 0, ...batting },
  }) as BatterGameStatRecord;

const pitch = (gameId: string, playerId: string, line: Partial<PitcherGameStatRecord>) =>
  ({
    gameId,
    playerId,
    teamId: "ct_b",
    nameAtGameTime: `Name ${playerId}`,
    outsPitched: 0,
    strikeoutsRecorded: 0,
    earnedRuns: 0,
    saves: 0,
    ...line,
  }) as PitcherGameStatRecord;

const leader = (leaders: ReturnType<typeof seasonLeaders>, kind: string) =>
  leaders.find((each) => each.kind === kind);

describe("seasonLeaders", () => {
  it("adds up a player's games and says who they played for", () => {
    const leaders = seasonLeaders(
      [
        bat("g1", "p1", { atBats: 4, hits: 1, homers: 1, rbi: 1 }),
        bat("g2", "p1", { atBats: 4, hits: 1, homers: 1, rbi: 1 }),
        bat("g1", "p2", { atBats: 4, hits: 2, rbi: 3 }, "ct_b"),
      ],
      [],
    );
    expect(leader(leaders, "hr")).toEqual({
      kind: "hr",
      playerId: "p1",
      teamId: "ct_a",
      name: "Name p1",
      value: 2,
      tiedWith: 0,
    });
    expect(leader(leaders, "rbi")).toMatchObject({ playerId: "p2", teamId: "ct_b", value: 3 });
  });

  it("gives the batting title to a regular, not to somebody with one lucky game", () => {
    const leaders = seasonLeaders(
      [
        bat("g1", "regular", { atBats: 3, hits: 1, walks: 1 }),
        bat("g2", "regular", { atBats: 3, hits: 1, walks: 1 }),
        bat("g1", "lucky", { atBats: 1, hits: 1 }),
      ],
      [],
    );
    expect(leader(leaders, "avg")).toMatchObject({ playerId: "regular", value: 1 / 3 });
  });

  it("gives the ERA title to somebody with an inning for each team game", () => {
    const leaders = seasonLeaders(
      [],
      [
        pitch("g1", "starter", { outsPitched: 18, earnedRuns: 2 }),
        pitch("g2", "other", { outsPitched: 18, earnedRuns: 6 }),
        pitch("g1", "closer", { outsPitched: 3, saves: 1 }),
      ],
    );
    expect(leader(leaders, "era")).toMatchObject({ playerId: "starter", value: 3 });
    expect(leader(leaders, "saves")).toMatchObject({ playerId: "closer", value: 1 });
  });

  it("counts those who share the lead", () => {
    const leaders = seasonLeaders(
      [],
      [
        pitch("g1", "a", { outsPitched: 27, earnedRuns: 1, saves: 1 }),
        pitch("g1", "b", { outsPitched: 27, earnedRuns: 1, saves: 1 }),
        pitch("g1", "c", { outsPitched: 27, earnedRuns: 2, saves: 1 }),
      ],
    );
    expect(leader(leaders, "saves")).toMatchObject({ playerId: "a", tiedWith: 2 });
    expect(leader(leaders, "era")).toMatchObject({ playerId: "a", tiedWith: 1 });
  });

  it("leaves out what nobody did, but keeps a perfect ERA", () => {
    const leaders = seasonLeaders(
      [bat("g1", "p1", { atBats: 4 })],
      [pitch("g1", "p2", { outsPitched: 27 })],
    );
    expect(leaders.map(({ kind, value }) => [kind, value])).toEqual([["era", 0]]);
    expect(seasonLeaders([], [])).toEqual([]);
  });

  it("asks for no more than the longest season over a whole career", () => {
    const games = (from: number, to: number, playerId: string) =>
      Array.from({ length: to - from }, (_, i) =>
        bat(`g${from + i}`, playerId, { atBats: 4, hits: 1 }),
      );
    // A newcomer with 50 of the team's 200 games.
    const lines = [...games(0, 150, "veteran"), ...games(150, 200, "newcomer")].map((line) =>
      line.playerId === "newcomer" ? { ...line, batting: { ...line.batting, hits: 2 } } : line,
    );
    expect(leader(seasonLeaders(lines, []), "avg")).toBeUndefined();
    expect(leader(seasonLeaders(lines, [], LONGEST_SEASON), "avg")).toMatchObject({
      playerId: "newcomer",
      value: 0.5,
    });
  });
});
