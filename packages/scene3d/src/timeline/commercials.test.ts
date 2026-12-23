import { expect, it } from "vitest";

import { showBefore } from "../renderer/ballpark/screenShow";
import { commercialBefore, SPONSORS } from "./commercials";

const games = Array.from({ length: 200 }, (_, i) => `game-${i}`);
const halves = Array.from({ length: 24 }, (_, i) => ({
  inning: Math.floor(i / 2) + 1,
  half: (i % 2) as 0 | 1,
}));
const night = (game: string) =>
  halves.flatMap(({ inning, half }) => {
    const sponsor = commercialBefore(game, inning, half);
    return sponsor ? [{ sponsor, inning, half }] : [];
  });

it("has two different commercials a game, and gives every sponsor a turn", () => {
  const seen = games.map((game) => night(game).map(({ sponsor }) => sponsor));
  expect(seen.every((ads) => ads.length === 2 && ads[0] !== ads[1])).toBe(true);
  const counts = SPONSORS.map((s) => seen.flat().filter((ad) => ad === s).length);
  expect(Math.min(...counts)).toBeGreaterThan(35);
});

it("leaves the first pitch, the seventh-inning stretch and the big screen's shows alone", () => {
  const taken = games.flatMap((game) => night(game).map(({ inning, half }) => `${inning}-${half}`));
  expect(taken).not.toContain("1-0");
  expect(taken).not.toContain("7-1");
  const feed = { away: "AWY", home: "HOM", score: [0, 0], balls: 0, strikes: 0, outs: 0 } as const;
  const shows = games.flatMap((game) =>
    halves
      .filter(({ inning, half }) => showBefore({ ...feed, game, inning, half }))
      .map(({ inning, half }) => `${inning}-${half}`),
  );
  expect(shows.length).toBeGreaterThan(300);
  expect(shows.filter((at) => taken.includes(at))).toEqual([]);
});
