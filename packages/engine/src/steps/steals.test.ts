import { describe, expect, it } from "vitest";

import { takeTurn } from "../../takeTurn";
import type { Game, Strategy } from "../contract";
import { raceSteals, TEAM_KINDS, testSetup } from "../testing";
import { stealChance } from "./forecast";
import { advance, createGame } from "./index";

const STYLES: Strategy[] = ["aggressive", "contact", "balanced", "power", "patient"];
/** `ENGINE_GAMES=1000` runs enough races to hold every five points to within two (FR-19). */
const FULL = Number(process.env.ENGINE_GAMES ?? 60) >= 1000;

/** After half an inning, with one runner on first or second: another team, runner and strategy each time. */
const spots = (count: number) =>
  Array.from({ length: count }, (_, i) => {
    const kinds = [TEAM_KINDS.generated, TEAM_KINDS.starter, TEAM_KINDS.strong, 20];
    const setup = testSetup(1 + i, { spread: kinds[i % 4] });
    const game = structuredClone(advance(createGame(setup), { until: "half" }).game);
    const from = i % 3 === 0 ? 1 : 0;
    const team = game.now.teams[game.now.batting];
    team.strategy = STYLES[i % 5]!;
    const id = team.batting[(team.up + 1 + (i % 7)) % 9]!;
    const on = { id, pitcher: "x", earned: true };
    // Someone else on base changes nothing about the race.
    const other = { ...on, id: team.batting[(team.up + 8 + (i % 7)) % 9]! };
    const [first, third] = [i % 6 === 0 ? other : null, i % 6 === 1 ? other : null];
    game.now.bases = from ? [first, on, null] : [on, null, third];
    return { game, id };
  });

const runnerOnFirst = (speed: number, strategy: Strategy = "balanced") => {
  const setup = structuredClone(testSetup(1));
  const game: Game = advance(createGame(setup), { until: "phase" }).game;
  const id = setup.teams[0].lineup[3]!.id;
  Object.assign(game.setup.teams[0].players[id]!.ratings, { speed });
  game.now.teams[0].strategy = strategy;
  game.now.bases = [{ id, pitcher: "x", earned: true }, null, null];
  return { game, id };
};
const chanceAt = (speed: number, strategy?: Strategy) => {
  const { game, id } = runnerOnFirst(speed, strategy);
  return stealChance(game, id);
};

describe("the chance of a steal", () => {
  it("leaves something to ask about on the slowest team, and little doubt with the fastest", () => {
    expect(chanceAt(-20)).toBeGreaterThan(0.62);
    expect(chanceAt(-10)).toBeGreaterThan(0.67);
    expect(chanceAt(0)).toBeGreaterThan(0.72);
    expect(chanceAt(0)).toBeLessThan(0.82);
    expect(chanceAt(20)).toBeGreaterThan(0.88);
    expect(chanceAt(20)).toBeLessThan(0.97);
  });

  it("is what comes out when the race is run", async () => {
    for (const speed of [-20, 0, 20])
      for (const strategy of STYLES) {
        await takeTurn();
        const { game, id } = runnerOnFirst(speed, strategy);
        expect(Math.abs(stealChance(game, id) - raceSteals(game, id, 1500))).toBeLessThan(0.045);
      }
  });

  it("is best for an aggressive team and least for a patient one", () => {
    const all = (["patient", "power", "balanced", "contact", "aggressive"] as const).map((style) =>
      chanceAt(0, style),
    );
    expect(all).toEqual([...all].sort((a, b) => a - b));
    expect(all[4]! - all[2]!).toBeGreaterThan(0.02);
    expect(all[2]! - all[0]!).toBeGreaterThan(0.015);
  });

  it("holds in every band of five points", async () => {
    const tries = 100;
    const bands = new Map<number, { races: number; said: number; safe: number }>();
    for (const [i, { game, id }] of spots(FULL ? 3000 : 200).entries()) {
      await takeTurn();
      const said = stealChance(game, id);
      const key = Math.floor(said * 20) * 5;
      const band = bands.get(key) ?? { races: 0, said: 0, safe: 0 };
      bands.set(key, band);
      band.races += tries;
      band.said += said * tries;
      band.safe += raceSteals(game, id, tries, 1000 + i) * tries;
    }
    const full = [...bands].filter(([, { races }]) => races >= (FULL ? 5000 : 2000));
    expect(full.length).toBeGreaterThanOrEqual(FULL ? 8 : 4);
    for (const [band, { races, said, safe }] of full)
      expect(Math.abs(said - safe) / races, `${band}%`).toBeLessThan(FULL ? 0.02 : 0.04);
  }, 600_000);
});
