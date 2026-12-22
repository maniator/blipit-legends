import { describe, expect, it } from "vitest";

import type { LivePlay, OnBase, Situation } from "../contract";
import { createGame } from "../steps";
import { testSetup } from "../testing";
import { afterPlay, awardFirst, countAfter, isInfieldFly, ruleOnPlay } from "./index";

const rules = { innings: 9, extraInningRunner: true };
const on = (id: string): OnBase => ({ id, pitcher: "p", earned: true });
const situation = (change: Partial<Situation> = {}): Situation => ({
  ...createGame(testSetup(1)).now,
  inning: 3,
  batting: 0,
  ...change,
});
const play = (change: Partial<LivePlay>): LivePlay => ({
  tick: 300,
  start: "contact",
  away: null,
  going: null,
  launch: null,
  bunt: false,
  ball: { mode: "held", by: "ss", since: 100 },
  fielders: [],
  runners: [],
  outsBefore: 0,
  outs: [],
  scored: [],
  reached: [],
  firstUp: null,
  handled: [],
  errors: [],
  landing: null,
  foul: false,
  caught: false,
  infieldFly: false,
  over: null,
  throws: 0,
  quiet: 10,
  control: {},
  intents: {},
  track: null,
  ...change,
});
const runner = (
  id: string,
  from: 0 | 1 | 2 | 3,
  touched: 0 | 1 | 2 | 3 | 4,
  done: "out" | "scored" | null = null,
) => ({ id, from, touched, along: 0, pace: 0, speed: 8, starts: 0, mustReturn: false, done });
const rule = (p: LivePlay, now: Situation) => ruleOnPlay(p, now, rules, "b", null, null, "p");

describe("the count", () => {
  it("doesn't end on a foul, unless it was a bunt", () => {
    const full = { balls: 3, strikes: 2 };
    expect(countAfter(full, "foul", false)).toEqual({ ...full, ends: null });
    expect(countAfter(full, "foul", true).ends).toBe("strikeout");
    expect(countAfter(full, "ball", false).ends).toBe("walk");
    expect(countAfter(full, "calledStrike", false).ends).toBe("strikeout");
  });
});

describe("a walk", () => {
  it("moves only the runners who have to", () => {
    const now = situation({ bases: [null, on("r2"), on("r3")] });
    const ruling = awardFirst(now, "b", "p", "walk");
    expect(ruling.bases.map((r) => r?.id)).toEqual(["b", "r2", "r3"]);
    expect(ruling.runs).toEqual([]);
  });
  it("with the bases full brings one in", () => {
    const now = situation({ bases: [on("r1"), on("r2"), on("r3")] });
    const ruling = awardFirst(now, "b", "p", "walk");
    expect(ruling.bases.map((r) => r?.id)).toEqual(["b", "r1", "r2"]);
    expect(ruling.runs).toMatchObject([{ id: "r3", battedIn: true, earned: true }]);
  });
});

describe("runs on the third out", () => {
  const now = situation({ outs: 2, bases: [on("r1"), null, on("r3")] });
  const base = {
    outsBefore: 2,
    scored: [{ id: "r3", tick: 150 }],
    runners: [runner("r3", 3, 4, "scored"), runner("r1", 1, 2, "out"), runner("b", 0, 1)],
    reached: [
      { id: "r3", bag: 4 as const, tick: 150 },
      { id: "b", bag: 1 as const, tick: 210 },
    ],
  };
  it("don't count when it is a force, even if the runner was home first", () => {
    const outs = [{ id: "r1", how: "force" as const, credit: [], at: null, tick: 200 }];
    expect(rule(play({ ...base, outs }), now).runs).toEqual([]);
  });
  it("count when the runner was home before a tag", () => {
    const outs = [{ id: "r1", how: "tag" as const, credit: [], at: null, tick: 200 }];
    expect(rule(play({ ...base, outs }), now).runs).toHaveLength(1);
  });
  it("don't count when the tag came first", () => {
    const outs = [{ id: "r1", how: "tag" as const, credit: [], at: null, tick: 140 }];
    expect(rule(play({ ...base, outs }), now).runs).toEqual([]);
  });
});

describe("the scorer", () => {
  it("ends a walk-off double as a single when a single was enough", () => {
    const now = situation({ inning: 9, batting: 1, score: [2, 2], bases: [null, null, on("r3")] });
    const ruling = rule(
      play({
        scored: [{ id: "r3", tick: 150 }],
        runners: [runner("r3", 3, 4, "scored"), runner("b", 0, 2)],
        reached: [
          { id: "b", bag: 1, tick: 210 },
          { id: "b", bag: 2, tick: 400 },
        ],
      }),
      now,
    );
    expect(ruling.batter).toBe("single");
    expect(ruling.runs).toHaveLength(1);
  });
  it("counts every run of a walk-off homer", () => {
    const now = situation({ inning: 9, batting: 1, score: [2, 2], bases: [null, null, on("r3")] });
    const ruling = rule(
      play({
        over: "fence",
        scored: [
          { id: "r3", tick: 200 },
          { id: "b", tick: 200 },
        ],
        runners: [runner("r3", 3, 4, "scored"), runner("b", 0, 4, "scored")],
        reached: [{ id: "b", bag: 4, tick: 200 }],
      }),
      now,
    );
    expect(ruling.batter).toBe("homeRun");
    expect(ruling.runs).toHaveLength(2);
  });
  it("gives a batter who reached on an error no hit, and that run isn't earned", () => {
    const reached = [{ id: "b", bag: 1 as const, tick: 210 }];
    const errors = [
      { id: "ss", tick: 100, how: "drop" as const, inAir: false, effort: "routine" as const },
    ];
    const ruling = rule(play({ errors, reached, runners: [runner("b", 0, 1)] }), situation());
    expect(ruling.batter).toBe("error");
    expect(ruling.bases[0]).toMatchObject({ id: "b", earned: false });
  });
  it("calls a fly that brings a run in a sacrifice", () => {
    const now = situation({ outs: 1, bases: [null, null, on("r3")] });
    const ruling = rule(
      play({
        outsBefore: 1,
        caught: true,
        outs: [{ id: "b", how: "caught", credit: ["lf"], at: null, tick: 200 }],
        scored: [{ id: "r3", tick: 420 }],
        runners: [runner("r3", 3, 4, "scored"), runner("b", 0, 0, "out")],
      }),
      now,
    );
    expect(ruling.batter).toBe("sacrificeFly");
    expect(ruling.runs).toMatchObject([{ battedIn: true, earned: true }]);
  });
  it("credits a bunt that moves the runner over", () => {
    const now = situation({ bases: [on("r1"), null, null] });
    const ruling = rule(
      play({
        bunt: true,
        outs: [{ id: "b", how: "force", credit: ["p", "2b"], at: 1, tick: 190 }],
        runners: [runner("r1", 1, 2), runner("b", 0, 0, "out")],
      }),
      now,
    );
    expect(ruling.batter).toBe("sacrificeBunt");
  });
  it("gives the batter a run batted in for a sacrifice bunt that scores one", () => {
    const now = situation({ bases: [null, null, on("r3")] });
    const ruling = rule(
      play({
        bunt: true,
        outs: [{ id: "b", how: "force", credit: ["p", "1b"], at: 1, tick: 190 }],
        scored: [{ id: "r3", tick: 170 }],
        runners: [runner("r3", 3, 4, "scored"), runner("b", 0, 0, "out")],
      }),
      now,
    );
    expect(ruling.batter).toBe("sacrificeBunt");
    expect(ruling.runs).toMatchObject([{ id: "r3", battedIn: true, earned: true }]);
  });
});

describe("the end", () => {
  it("comes in the bottom of the ninth as soon as the home team leads", () => {
    expect(afterPlay(situation({ inning: 9, batting: 1, score: [2, 3] }), rules)).toBe("gameOver");
    expect(afterPlay(situation({ inning: 9, batting: 1, score: [3, 3], outs: 3 }), rules)).toBe(
      "halfOver",
    );
  });
  it("skips the bottom of the ninth when the home team already leads", () => {
    expect(afterPlay(situation({ inning: 9, score: [2, 3], outs: 3 }), rules)).toBe("gameOver");
    expect(afterPlay(situation({ inning: 9, score: [3, 2], outs: 3 }), rules)).toBe("halfOver");
  });
});

describe("the infield fly", () => {
  const pop = { speed: 30, angle: 65, spray: 0 };
  it("needs a force at third and fewer than two out", () => {
    const now = situation({ bases: [on("r1"), on("r2"), null] });
    expect(isInfieldFly(now, pop, 30, false)).toBe(true);
    expect(isInfieldFly({ ...now, outs: 2 }, pop, 30, false)).toBe(false);
    expect(isInfieldFly({ ...now, bases: [on("r1"), null, null] }, pop, 30, false)).toBe(false);
    expect(isInfieldFly(now, pop, 30, true)).toBe(false);
  });
});
