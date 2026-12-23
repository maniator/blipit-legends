import { describe, expect, it } from "vitest";

import { takeTurn } from "../../takeTurn";
import type { Game, GameEvent, Order, Player, Situation } from "../contract";
import { battingRatings, playerOf } from "../people";
import { advance, createGame } from "../steps";
import { playGame, testSetup } from "../testing";
import {
  buntBrain,
  hookBrain,
  isBuntSpot,
  isLightBat,
  isTimeForAWalk,
  isTimeForTheBench,
  isWorthABat,
  pickReliever,
  stealNeeds,
  wantsStealAsked,
} from "./manager";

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

describe("a rested bullpen", () => {
  const { setup, now } = createGame(testSetup(1));
  const batter = playerOf(setup, 0, now.teams[0].batting[0]!);
  const model = playerOf(setup, 1, now.teams[1].bullpen[0]!);
  const arm = (id: string, skill: number, condition?: number): Player => ({
    ...{ ...model, id, throws: "R" },
    ratings: { ...model.ratings, velocity: skill, control: skill, movement: skill },
    condition,
  });
  const at = (inning: number, score: [number, number]): Situation => ({ ...now, inning, score });
  const [saves, close, lost] = [at(9, [2, 3]), at(8, [3, 3]), at(6, [9, 1])];
  const comes = (spot: Situation, pen: Player[]) => pickReliever(spot, 1, pen, batter, 9);

  it("sends the fresher of two equal arms, in every kind of game", () => {
    for (const spot of [saves, close, lost])
      for (const pen of [
        [arm("tired", 0, 0.4), arm("fresh", 0)],
        [arm("fresh", 0), arm("tired", 0, 0.4)],
      ])
        expect(comes(spot, pen)).toBe("fresh");
    const three = [arm("tired", 0, 0.4), arm("fresh", 0), arm("closer", 5)];
    expect(comes(close, three)).toBe("fresh");
    expect(comes(close, [arm("closer", 5, 0.3), arm("one", 0), arm("two", -1)])).toBe("one");
    // Better the closer early than somebody with nothing left.
    expect(comes(close, [arm("closer", 5), arm("tired", 0, 0.2)])).toBe("closer");
  });

  it("doesn't bring in a spent closer for a fresh pitcher in the ninth", () => {
    const on = (condition: number) =>
      hookBrain(
        { ...saves, teams: saves.teams.map((t) => ({ ...t, pitches: 5 })) as Situation["teams"] },
        ...([1, arm("p", 0), [arm("closer", 3, condition), arm("r", 0)], batter] as const),
        { starter: false, innings: 9 },
      );
    expect(on(1)).toBe("closer");
    expect(on(0)).toBeNull();
  });

  it("still sends a tired arm who is much better, and nobody is ruled out", () => {
    expect(comes(saves, [arm("ace", 8, 0.8), arm("other", 0)])).toBe("ace");
    expect(comes(saves, [arm("ace", 8, 0.2), arm("other", 4)])).toBe("other");
    expect(comes(saves, [arm("only", 0, 0)])).toBe("only");
  });

  it("spares whoever starts one of the next games", () => {
    const starter = { ...arm("starter", 8), startsSoon: true };
    for (const spot of [saves, close, lost]) {
      expect(comes(spot, [starter, arm("tired", -5, 0.1)])).toBe("tired");
      expect(comes(spot, [starter])).toBe("starter");
    }
    const tiredPitcher = structuredClone(lost) as Situation;
    tiredPitcher.teams[1].pitches = 150;
    const hook = (pen: Player[]) =>
      hookBrain(tiredPitcher, 1, arm("p", 0), pen, batter, { starter: true, innings: 9 });
    expect(hook([starter])).toBeNull();
    expect(hook([starter, arm("r", 0)])).toBe("r");
  });

  it("gives a lost game to the least of the rested arms", () => {
    const pen = [arm("ace", 8), arm("least", -8), arm("tired", -9, 0.2)];
    expect(comes(lost, pen)).toBe("least");
  });

  it("lets a starter go on with a shutout late in the game", () => {
    const stays = (inning: number, allowed: number) => {
      const spot = structuredClone(at(inning, [0, 4])) as Situation;
      Object.assign(spot.teams[1], { pitches: 92, allowed });
      const options = { starter: true, innings: 9 };
      return hookBrain(spot, 1, arm("p", 0), [arm("r", 0)], batter, options) === null;
    };
    expect([stays(8, 0), stays(8, 1), stays(5, 0)]).toEqual([true, false, false]);
  });

  it("takes a pitcher who came in tired out sooner", () => {
    const leaves = (condition: number, pitches: number) => {
      const spot = structuredClone(at(5, [1, 1])) as Situation;
      spot.teams[1].pitches = pitches;
      const options = { starter: true, innings: 9 };
      return hookBrain(spot, 1, arm("p", 0, condition), [arm("r", 0)], batter, options) !== null;
    };
    const lasts = (condition: number) => {
      let pitches = 1;
      while (!leaves(condition, pitches)) pitches++;
      return pitches;
    };
    expect(lasts(0.2)).toBeLessThan(lasts(1) - 5);
    expect(lasts(0.2)).toBeGreaterThan(lasts(1) - 15);
  });
});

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

  it("sends a pinch hitter only when it makes the matchup better", async () => {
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
          expect(isWorthABat(on!, off!, pitcher)).toBe(true);
          sent++;
        }
        game = next.game;
      }
    }
    expect(sent).toBeGreaterThan(10);
  });
});

describe("when the computer runs", () => {
  const { now, setup } = createGame(testSetup(1));
  const close = { ...now, batting: 0 as const, outs: 1 };
  const average = { lightBat: true, quicker: 1 };

  it("asks for less with an out, a close game, a light bat up or a quick runner on", () => {
    const best = stealNeeds(close, 0.67, average);
    expect(stealNeeds({ ...close, outs: 0 }, 0.67, average)).toBeGreaterThan(best);
    expect(stealNeeds({ ...close, score: [0, 2] }, 0.67, average)).toBeGreaterThan(best);
    expect(stealNeeds(close, 0.67, { ...average, lightBat: false })).toBe(1);
    const third = stealNeeds(close, 0.67, { ...average, quicker: 2 });
    expect(third).toBeGreaterThan(best);
    expect(stealNeeds(close, 0.67, { ...average, quicker: 3 })).toBeGreaterThan(third);
  });

  it("also runs with two out, but not from second", () => {
    const runner = { id: "r", pitcher: "p", earned: true };
    const with2 = { ...close, outs: 2 };
    expect(wantsStealAsked({ ...with2, bases: [runner, null, null] })).toEqual({ from: 1 });
    expect(wantsStealAsked({ ...with2, bases: [null, runner, null] })).toBeNull();
    expect(wantsStealAsked({ ...close, bases: [null, runner, null] })).toEqual({ from: 2 });
  });

  it("doesn't run in a game that is decided, or late when one run isn't enough", () => {
    expect(stealNeeds({ ...close, score: [6, 0] }, 0.67, average)).toBe(1);
    expect(stealNeeds({ ...close, score: [0, 4] }, 0.67, average)).toBe(1);
    expect(stealNeeds({ ...close, inning: 8, score: [0, 2] }, 0.67, average)).toBe(1);
  });

  it("calls a bat light when it is worse than the rest of the lineup", () => {
    const [team] = setup.teams;
    const lineup = team.lineup.map(({ id }) => structuredClone(playerOf(setup, 0, id)));
    const pitcher = playerOf(setup, 1, setup.teams[1].startingPitcher);
    Object.assign(lineup[0]!.ratings, { contact: -20, power: -20 });
    Object.assign(lineup[1]!.ratings, { contact: 20, power: 20 });
    expect(isLightBat(lineup[0]!, lineup, pitcher)).toBe(true);
    expect(isLightBat(lineup[1]!, lineup, pitcher)).toBe(false);
  });

  describe("does the other things when managers do", () => {
    const [team] = setup.teams;
    const pitcher = playerOf(setup, 1, setup.teams[1].startingPitcher);
    const bat = (value: number, from = 0): Player => {
      const player = structuredClone(playerOf(setup, 0, team.lineup[from]!.id));
      Object.assign(player, { bats: "R", id: `${from}` });
      Object.assign(player.ratings, { contact: value, power: 0 });
      return player;
    };
    const on = { id: "r", pitcher: "p", earned: true };
    const spot = (more: Partial<Situation>): Situation => ({ ...close, inning: 7, ...more });

    it("bunts with nobody out and somebody to move over, in any inning but the first", () => {
      const at = (more: Partial<Situation>) =>
        isBuntSpot(spot({ outs: 0, bases: [on, null, null], ...more }));
      expect(at({})).toBe(true);
      expect(at({ inning: 2, bases: [on, on, null] })).toBe(true);
      expect(at({ inning: 1 })).toBe(false);
      expect(at({ outs: 1 })).toBe(false);
      expect(at({ strikes: 2 })).toBe(false);
      expect(at({ bases: [on, null, on] })).toBe(false);
      expect(at({ bases: [null, null, null] })).toBe(false);
      expect(at({ score: [0, 2] })).toBe(false);
      expect(at({ score: [3, 0] })).toBe(false);
    });

    it("bunts only with its worst bats, one early and two late", () => {
      const lineup = [-3, -2, -1, 0, 1, 2, 3, 4, 5].map((value, i) => bat(value, i));
      const bunts = (inning: number) =>
        lineup.filter((b) => buntBrain(spot({ inning }), b, lineup, pitcher) === "bunt").length;
      expect([bunts(3), bunts(8)]).toEqual([1, 2]);
    });

    it("walks nobody on purpose who would be the run that ties or wins", () => {
      const at = (more: Partial<Situation>) =>
        isTimeForAWalk(spot({ outs: 2, bases: [null, on, null], ...more }));
      expect(at({})).toBe(true);
      expect(at({ outs: 1, score: [3, 0] })).toBe(true);
      expect(at({ score: [2, 3] })).toBe(false);
      expect(at({ score: [6, 0] })).toBe(false);
      expect(at({ outs: 0 })).toBe(false);
      expect(at({ inning: 5 })).toBe(false);
      expect(at({ bases: [on, on, null] })).toBe(false);
      expect(at({ bases: [null, null, null] })).toBe(false);
    });

    it("sends a pinch hitter from the seventh on, for the other hand but not for a far worse bat", () => {
      expect(isTimeForTheBench(spot({}))).toBe(true);
      expect(isTimeForTheBench(spot({ inning: 6 }))).toBe(false);
      expect(isTimeForTheBench(spot({ balls: 1 }))).toBe(false);
      expect(isTimeForTheBench(spot({ score: [3, 0] }))).toBe(false);
      const same = bat(0);
      same.bats = pitcher.throws;
      const other = (value: number): Player => ({
        ...bat(value),
        bats: pitcher.throws === "R" ? "L" : "R",
      });
      expect(isWorthABat(other(0), same, pitcher)).toBe(true);
      expect(isWorthABat(other(-3), same, pitcher)).toBe(false);
    });
  });
});
