import { describe, expect, it } from "vitest";

import { makePlayer, makeTeam } from "@test/helpers/customTeams";

import { currentPlayerNames } from "./currentPlayerNames";

describe("currentPlayerNames", () => {
  it("lists everybody on the roster by id", () => {
    const team = makeTeam({
      roster: {
        schemaVersion: 1,
        lineup: [makePlayer({ id: "a", name: "Ann" })],
        bench: [makePlayer({ id: "b", name: "Bob" })],
        pitchers: [makePlayer({ id: "c", name: "Cal" })],
      },
    });
    expect([...currentPlayerNames(team)]).toEqual([
      ["a", "Ann"],
      ["b", "Bob"],
      ["c", "Cal"],
    ]);
  });

  it("is empty without a team", () => {
    expect(currentPlayerNames(undefined).size).toBe(0);
    expect(currentPlayerNames(null).size).toBe(0);
  });
});
