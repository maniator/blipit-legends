import { describe, expect, it } from "vitest";

import { playingTeamsReason } from "./playingTeams";

describe("playingTeamsReason", () => {
  it("is null when every team is free", () => {
    expect(playingTeamsReason([])).toBeNull();
  });

  it("names the teams by the season they are in", () => {
    const reason = playingTeamsReason([
      { name: "Reno Owls", seasonName: "Coast League" },
      { name: "Reno Suns", seasonName: "Hill League" },
      { name: "Reno Kings", seasonName: "Coast League" },
    ]);
    expect(reason).toBe(
      "Already playing in another league: Reno Owls and Reno Kings (Coast League); " +
        "Reno Suns (Hill League). To free them, finish or abandon those seasons.",
    );
    expect(playingTeamsReason([{ name: "Reno Owls", seasonName: "Coast League" }])).toBe(
      "Already playing in another league: Reno Owls (Coast League). " +
        "To free it, finish or abandon that season.",
    );
  });
});
