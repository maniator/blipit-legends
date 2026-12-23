import { describe, expect, it } from "vitest";

import { seasonByPlayingTeam } from "./playingTeams";

const season = (status: "active" | "complete" | "abandoned", ...leagues: string[][]) => ({
  status,
  leagues: leagues.map((teamIds, i) => ({ id: `${i}`, name: "", teamIds, dhEnabled: true })),
});

describe("seasonByPlayingTeam", () => {
  it("knows the teams of every running season, from all its leagues, and no others", () => {
    const first = season("active", ["a", "b"], ["c"]);
    const second = season("active", ["d"]);
    const playing = seasonByPlayingTeam([
      first,
      second,
      season("complete", ["e"]),
      season("abandoned", ["f"]),
    ]);
    expect([...playing.keys()]).toEqual(["a", "b", "c", "d"]);
    expect(playing.get("c")).toBe(first);
    expect(playing.get("d")).toBe(second);
  });
});
