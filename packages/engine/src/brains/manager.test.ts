import { describe, expect, it } from "vitest";

import { takeTurn } from "../../takeTurn";
import type { Game, GameEvent, Order } from "../contract";
import { battingRatings, playerOf } from "../people";
import { advance, createGame } from "../steps";
import { playGame, testSetup } from "../testing";
import { isBetterBat } from "./manager";

/** What the computer decides right now: its calls, changes and strategy, but not the pitch. */
const decisions = (game: Game) => {
  const { game: after, events } = advance(game, { until: "phase" });
  const calls = events.flatMap((e: GameEvent) =>
    e.type === "decided"
      ? [[e.kind, e.value, e.chance]]
      : e.type === "changed"
        ? [[e.as, e.out, e.in]]
        : [],
  );
  return { calls, strategies: after.now.teams.map((team) => team.strategy) };
};

describe("the computer manager", () => {
  it("rolls no dice: another seed and another pitch number change none of its decisions", async () => {
    const kinds = new Set<unknown>();
    let compared = 0;
    for (let seed = 1; seed <= 12; seed++) {
      await takeTurn();
      let game = createGame(testSetup(seed, { spread: 20 }));
      while (game.phase.at !== "final") {
        const here = decisions(game);
        for (const shift of [1, 977]) {
          const other: Game = {
            ...game,
            setup: { ...game.setup, seed: game.setup.seed + shift },
            now: { ...game.now, pitchNo: game.now.pitchNo + shift },
          };
          expect(decisions(other)).toEqual(here);
          compared++;
        }
        here.calls.forEach(([kind]) => kinds.add(kind));
        game = advance(game, { until: "pitch" }).game;
      }
    }
    expect(compared).toBeGreaterThan(5000);
    for (const kind of ["steal", "count30", "count02", "pinchHitter", "pitch"])
      expect(kinds).toContain(kind);
  });

  it("differs from another manager only by its settings", () => {
    const starters = (quickHook: number) => {
      let pitches = 0;
      for (let seed = 1; seed <= 6; seed++) {
        const first = ([0, 1] as const).map(
          (side): Order => ({ do: "settings", side, value: { quickHook } }),
        );
        const { book } = playGame(testSetup(seed), { first });
        for (const team of book.teams) pitches += team.pitchers[team.mound[0]!]!.pitches;
      }
      return pitches / 12;
    };
    expect(starters(1)).toBeLessThan(starters(0) - 15);
  });

  it("never runs, bunts or walks anyone when that is turned off", async () => {
    const off = { steal: false, bunt: false, intentionalWalk: false, pinchHitter: false };
    for (let seed = 1; seed <= 6; seed++) {
      await takeTurn();
      const first = ([0, 1] as const).map((side): Order => ({ do: "settings", side, value: off }));
      const { book } = playGame(testSetup(seed, { spread: 20 }), { first });
      const made = book.decisions.map((d) => d.kind);
      for (const kind of ["steal", "bunt", "intentionalWalk", "pinchHitter"])
        expect(made).not.toContain(kind);
    }
  });

  it("sends a pinch hitter only when it makes the matchup clearly better", async () => {
    let sent = 0;
    for (let seed = 1; seed <= 25; seed++) {
      await takeTurn();
      let game = createGame(testSetup(seed, { spread: 20 }));
      while (game.phase.at !== "final") {
        const next = advance(game, { until: "phase" });
        for (const e of next.events) {
          if (e.type !== "changed" || e.as !== "bat") continue;
          const { now, setup } = next.game;
          const pitcher = playerOf(
            setup,
            e.side === 0 ? 1 : 0,
            now.teams[e.side ? 0 : 1].fielders.P,
          );
          const [on, off] = [e.in, e.out].map((id) => {
            const player = playerOf(setup, e.side, id);
            return { ...player, ratings: battingRatings(player, now.teams[e.side].turns[id]) };
          });
          expect(isBetterBat(on!, off!, pitcher)).toBe(true);
          sent++;
        }
        game = next.game;
      }
    }
    expect(sent).toBeGreaterThan(10);
  });
});
