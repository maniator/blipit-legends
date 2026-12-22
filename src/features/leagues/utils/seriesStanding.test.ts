import type { PlayoffSeries } from "@blipit/league";
import { describe, expect, it } from "vitest";

import { seriesStanding } from "./seriesStanding";

const standing = (
  round: PlayoffSeries["round"],
  bestOf: PlayoffSeries["bestOf"],
  [owls, foxes]: [number, number],
): string => {
  const needed = (bestOf + 1) / 2;
  const winner = owls === needed ? "Owls" : foxes === needed ? "Foxes" : null;
  return seriesStanding(
    { leagues: [{ name: "East League" }, { name: "The Big Show" }] },
    {
      round,
      bestOf,
      games: [],
      higherSeed: "Owls",
      lowerSeed: "Foxes",
      wins: { Owls: owls, Foxes: foxes },
      winner,
      loser: winner && (winner === "Owls" ? "Foxes" : "Owls"),
    },
    (id) => id,
  );
};

describe("seriesStanding", () => {
  it.each([
    ["semi1", 3, [0, 0], /two games reaches the final\. Owls .* host games 1 and 3\.$/],
    ["semi1", 3, [0, 1], "Foxes lead 1–0 and can reach the final in the next game."],
    ["semi2", 3, [1, 1], "Tied 1–1. The next game decides who reaches the final."],
    ["semi2", 3, [1, 2], "Foxes won it 2–1 and reached the final."],
    ["final", 3, [0, 0], /two games takes the title\. Owls .* host games 1 and 3\.$/],
    ["final", 3, [1, 1], "Tied 1–1. The next game decides the title."],
    ["final", 5, [0, 0], /three games takes the title\. Owls .* host games 1, 2 and 5\.$/],
    ["final", 5, [1, 0], "Owls lead 1–0."],
    ["final", 5, [1, 1], "Tied 1–1."],
    ["final", 5, [1, 2], "Foxes lead 2–1 and can win the title in the next game."],
    ["final", 5, [2, 2], "Tied 2–2. The next game decides the title."],
    ["final", 5, [3, 1], "Owls won it 3–1."],
    ["final", 7, [0, 0], /four games takes the title\. Owls .* host games 1, 2, 6 and 7\.$/],
    [
      "east-semi1",
      3,
      [0, 1],
      "Foxes lead 1–0 and can reach the East League final in the next game.",
    ],
    ["west-semi2", 3, [1, 1], "Tied 1–1. The next game decides who reaches the Big Show final."],
    ["west-final", 5, [3, 0], "Owls won it 3–0 and reached the final."],
  ] as const)("%s, best of %i, at %j", (round, bestOf, [owls, foxes], expected) => {
    expect(standing(round, bestOf, [owls, foxes])).toMatch(expected);
  });
});
