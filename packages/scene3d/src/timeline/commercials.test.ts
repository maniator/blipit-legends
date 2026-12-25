import { expect, it } from "vitest";

import { showBefore } from "../renderer/ballpark/screenShow";
import { commercialBefore, promoBefore, SPONSORS } from "./commercials";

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

it("has four different commercials a game, spread over it, and gives every sponsor a turn", () => {
  const seen = games.map((game) => night(game).map(({ sponsor }) => sponsor));
  // The owner: "more ad reads". There used to be two.
  expect(seen.every((ads) => ads.length === 4 && new Set(ads).size === 4)).toBe(true);
  for (const game of games) {
    const at = night(game).map(({ inning, half }) => inning * 2 + half - 2);
    // Never two in a row, and none that is only read if the home side bats in the ninth.
    at.slice(1).forEach((later, i) => expect(later - at[i]!, game).toBeGreaterThan(1));
    expect(at.at(-1), game).toBeLessThan(17);
  }
  const counts = SPONSORS.map((s) => seen.flat().filter((ad) => ad === s).length);
  expect(Math.min(...counts)).toBeGreaterThan(100);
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

it("promotes one show a game, in a break without a commercial, the stretch or a show on the big screen", () => {
  const shows = ["a", "b", "c"];
  const promos = games.map((game) =>
    halves.flatMap(({ inning, half }) => {
      const show = promoBefore(shows, game, inning, half);
      return show ? [{ show, inning, half, sponsor: commercialBefore(game, inning, half) }] : [];
    }),
  );
  expect(promos.every((night) => night.length === 1 && night[0]!.sponsor === null)).toBe(true);
  // Before the ninth is over, and after the big screen's race.
  const at = promos.flat().map(({ inning, half }) => inning * 2 + half - 2);
  expect(new Set(at)).toEqual(new Set([14, 15, 16]));
  const counts = shows.map((name) => promos.flat().filter(({ show }) => show === name).length);
  expect(Math.min(...counts)).toBeGreaterThan(40);
});
