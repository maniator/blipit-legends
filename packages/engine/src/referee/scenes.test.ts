import { describe, expect, it } from "vitest";

import type { FielderNow, GameEvent, LivePlay, OnBase, RunnerNow, Situation } from "../contract";
import { BAG_AT, ballAt, battedPath, LEG } from "../physics";
import { diceFor } from "../random";
import { advance, createGame } from "../steps";
import { testSetup } from "../testing";
import { isPlayOver, type PlayFact, ruleOnPlay, tickPlay } from "./index";

const RULES = { innings: 9, extraInningRunner: true };
const nobodyErrs = { drop: {}, wild: {} };
const dice = diceFor(1, 1);

const fielder = (spot: FielderNow["spot"], x: number, z: number): FielderNow => ({
  ...{ id: spot, spot, x, z, speed: 6.5, arm: 34, busyUntil: 0 },
});
const runner = (id: string, from: 0 | 1 | 2 | 3, along = from * LEG): RunnerNow => ({
  ...{ id, from, touched: from, along, speed: 8, starts: 0, mustReturn: false, done: null },
});
const on = (id: string): OnBase => ({ id, pitcher: "P", earned: true });
const situation = (change: Partial<Situation>): Situation => ({
  ...createGame(testSetup(1)).now,
  inning: 3,
  batting: 0,
  ...change,
});
const play = (change: Partial<LivePlay>): LivePlay => ({
  ...{ tick: 0, start: "contact", away: null, going: null, launch: null, bunt: false },
  ball: { mode: "held", by: "SS", since: 0 },
  fielders: [fielder("SS", -10, -45)],
  ...{ runners: [], outsBefore: 0, outs: [], scored: [], reached: [], firstUp: "SS" },
  ...{ handled: ["SS"], errors: [], caught: false, infieldFly: false, over: null, throws: 0 },
  ...{ quiet: 0, control: {}, intents: {}, track: null },
  ...change,
});
const run = (p: LivePlay, ticks: number): PlayFact[] => {
  const facts: PlayFact[] = [];
  for (let i = 0; i < ticks && !isPlayOver(p, facts); i++) tickPlay(p, nobodyErrs, dice, facts);
  return facts;
};
const rule = (p: LivePlay, now: Situation) => ruleOnPlay(p, now, RULES, "b", null, null, "P");

/** A fly ball that comes down on an outfielder. */
const fly = { speed: 38, angle: 38, spray: 0 };
const landing = ballAt(battedPath(fly, 0), battedPath(fly, 0).hang * 50 - 1);
const flyBall = (runners: RunnerNow[], intents: LivePlay["intents"]) =>
  play({
    ball: { mode: "batted", path: battedPath(fly, 0) },
    launch: fly,
    fielders: [fielder("CF", landing.x, landing.z)],
    runners: [...runners, runner("b", 0)],
    firstUp: null,
    handled: [],
    intents: { b: { do: "advance" }, ...intents },
  });

describe("a caught fly", () => {
  it("doesn't count a runner home who left too early, and sends them back", () => {
    const p = flyBall([runner("r3", 3)], { r3: { do: "advance" } });
    run(p, 180);
    expect(p.scored).toHaveLength(1);
    while (!p.caught) run(p, 1);
    expect(p.scored).toEqual([]);
    expect(p.runners[0]).toMatchObject({ mustReturn: true, done: null });
    // Told to hold, but there is only one way to go.
    p.intents = { r3: { do: "hold" } };
    run(p, 400);
    expect(rule(p, situation({ bases: [null, null, on("r3")] }))).toMatchObject({
      runs: [],
      batter: "out",
      bases: [null, null, { id: "r3" }],
    });
  });

  it("lets a runner who waited on the bag go home", () => {
    const p = flyBall([runner("r3", 3)], { r3: { do: "hold" } });
    while (!p.caught) run(p, 1);
    p.intents = { r3: { do: "advance" } };
    run(p, 400);
    const ruling = rule(p, situation({ bases: [null, null, on("r3")] }));
    expect(ruling).toMatchObject({ batter: "sacrificeFly", runs: [{ id: "r3", battedIn: true }] });
  });

  it("doubles off a runner whose bag is touched first", () => {
    const p = play({
      caught: true,
      fielders: [fielder("1B", BAG_AT[1][0], BAG_AT[1][1])],
      ball: { mode: "held", by: "1B", since: 0 },
      runners: [{ ...runner("r1", 1, 1.6 * LEG), mustReturn: true }],
    });
    run(p, 1);
    expect(p.outs).toMatchObject([{ id: "r1", how: "doubledOff", at: 1 }]);
  });
});

describe("two runners and one bag", () => {
  it("never both keep it: the one in front can't go back once the other has it", () => {
    const p = play({
      runners: [{ ...runner("r2", 2, 2.3 * LEG) }, { ...runner("r1", 1, 2 * LEG), touched: 2 }],
      start: "steal",
      intents: { r2: { do: "retreat" }, r1: { do: "hold" } },
    });
    run(p, 200);
    expect(p.quiet).toBe(0);
    expect(p.runners[0]!.along).toBeGreaterThan(2 * LEG);
  });

  it("each get one of their own when a play is stopped", () => {
    const p = play({
      runners: [runner("r1", 1, 1.4 * LEG), runner("b", 0, 0.5 * LEG)],
      intents: { r1: { do: "hold" }, b: { do: "hold" } },
    });
    const facts = run(p, 5000);
    expect(facts.some((f) => f.type === "stopped")).toBe(true);
    const ruling = rule(p, situation({ bases: [on("r1"), null, null] }));
    expect(ruling.bases.map((r) => r?.id)).toEqual(["b", "r1", undefined]);
  });
});

describe("a rundown", () => {
  it("ends with a tag when the fielder catches up", () => {
    const p = play({
      fielders: [fielder("SS", BAG_AT[2][0], BAG_AT[2][1])],
      runners: [runner("r1", 1, 1.6 * LEG)],
      start: "steal",
      intents: { r1: { do: "retreat" }, SS: { do: "go", to: BAG_AT[1] } },
    });
    p.runners[0]!.speed = 4;
    run(p, 400);
    expect(p.outs).toMatchObject([{ id: "r1", how: "tag" }]);
  });
});

describe("the scorer", () => {
  const reach = (id: string, bag: 1 | 2 | 3 | 4, tick: number) => ({ id, bag, tick });
  const done = (r: RunnerNow, touched: RunnerNow["touched"], how: RunnerNow["done"] = null) => ({
    ...{ ...r, touched, done: how },
  });

  it("charges a run as earned when the third out comes after it on the same play", () => {
    const p = play({
      outsBefore: 2,
      scored: [{ id: "r2", tick: 200 }],
      outs: [{ id: "b", how: "tag", credit: ["SS"], at: null, tick: 260 }],
      runners: [done(runner("r2", 2), 4, "scored"), done(runner("b", 0), 1, "out")],
      reached: [reach("b", 1, 180), reach("r2", 4, 200)],
    });
    const ruling = rule(p, situation({ outs: 2, bases: [null, on("r2"), null] }));
    expect(ruling.runs).toMatchObject([{ id: "r2", earned: true }]);
  });

  it("doesn't, once a third out has been given away", () => {
    const p = play({
      outsBefore: 2,
      scored: [{ id: "r2", tick: 200 }],
      runners: [done(runner("r2", 2), 4, "scored"), done(runner("b", 0), 1)],
      reached: [reach("b", 1, 180), reach("r2", 4, 200)],
    });
    const now = situation({ outs: 2, missedOuts: 1, bases: [null, on("r2"), null] });
    expect(rule(p, now).runs).toMatchObject([{ earned: false }]);
  });

  it("bats a run in on a fly with a second runner doubled off, but not on a double play grounder", () => {
    const base = {
      scored: [{ id: "r3", tick: 200 }],
      runners: [
        done(runner("r3", 3), 4, "scored"),
        done(runner("r1", 1), 1, "out"),
        done(runner("b", 0), 0, "out"),
      ],
      reached: [reach("r3", 4, 200)],
    };
    const now = situation({ bases: [on("r1"), null, on("r3")] });
    const flied = play({
      ...base,
      caught: true,
      outs: [
        { id: "b", how: "caught", credit: ["CF"], at: null, tick: 150 },
        { id: "r1", how: "doubledOff", credit: ["CF", "1B"], at: 1, tick: 260 },
      ],
    });
    expect(rule(flied, now).runs).toMatchObject([{ battedIn: true }]);
    const grounded = play({
      ...base,
      outs: [
        { id: "r1", how: "force", credit: ["SS", "2B"], at: 2, tick: 120 },
        { id: "b", how: "force", credit: ["2B", "1B"], at: 1, tick: 190 },
      ],
    });
    expect(rule(grounded, now).runs).toMatchObject([{ battedIn: false }]);
  });

  it("calls it a fielder's choice when they tag the runner going home instead", () => {
    const p = play({
      outs: [{ id: "r3", how: "tag", credit: ["SS", "C"], at: null, tick: 170 }],
      runners: [done(runner("r3", 3), 3, "out"), done(runner("b", 0), 1)],
      reached: [reach("b", 1, 210)],
    });
    expect(rule(p, situation({ bases: [null, null, on("r3")] })).batter).toBe("fieldersChoice");
  });

  it("gives a hit, not an error, when an outfielder bobbles a ball on the grass", () => {
    const p = play({
      fielders: [fielder("CF", 0, -90)],
      firstUp: "CF",
      errors: [{ id: "CF", tick: 175, how: "drop", inAir: false }],
      runners: [done(runner("b", 0), 1)],
      reached: [reach("b", 1, 205)],
    });
    expect(rule(p, situation({})).batter).toBe("single");
    // The same bobble with the batter on second costs a base.
    p.reached.push(reach("b", 2, 400));
    p.runners[0]!.touched = 2;
    expect(rule(p, situation({})).batter).toBe("single");
  });
});

describe("a ball off the wall", () => {
  it("can't be caught for an out", () => {
    const path = { ...battedPath({ speed: 45, angle: 30, spray: 0 }, 0), leaves: null, wall: 60 };
    const early = Math.floor((path.hang * 50 * 40) / path.carry);
    const late = Math.ceil((path.hang * 50 * 61) / path.carry);
    expect(ballAt(path, early).landed).toBe(false);
    expect(ballAt(path, late).landed).toBe(true);
  });
});

describe("over many games", () => {
  const games: GameEvent[][] = [];
  for (let seed = 1; seed <= 25; seed++)
    games.push(advance(createGame(testSetup(seed, { spread: 20 })), { until: "final" }).events);
  const plays = games.flat().flatMap((e) => (e.type === "playOver" ? [e] : []));

  it("there are hit batters, pitches that get away and strikeouts the batter runs on", () => {
    const results = new Set(plays.map((p) => p.ruling.batter));
    expect(results).toContain("hitByPitch");
    expect(plays.some((p) => p.away === "wildPitch")).toBe(true);
    const ran = plays.filter(
      (p) => p.ruling.batter === "strikeout" && !p.ruling.outs.some((o) => o.how === "strikeout"),
    );
    expect(ran.length).toBeGreaterThan(0);
  });

  it("nobody is charged an error that cost nothing", () => {
    for (const p of plays)
      if (p.errors.length > 0 && p.ruling.batter === "out")
        expect(p.after.bases.some(Boolean) || p.ruling.runs.length > 0).toBe(true);
  });

  it("a runner starts on second in extra innings, and that run isn't earned", () => {
    const extra = games.flat().filter((e) => e.type === "halfStart" && e.inning > 9);
    expect(extra.length).toBeGreaterThan(0);
    for (const e of extra) expect(e).toMatchObject({ runnerOnSecond: expect.any(String) });
    let scored = 0;
    for (const events of games) {
      let runner: string | null = null;
      for (const e of events) {
        if (e.type === "halfStart") runner = e.runnerOnSecond;
        if (e.type === "changed" && e.out === runner && !e.stays) runner = e.in;
        if (e.type !== "playOver" || runner === null) continue;
        const run = e.ruling.runs.find((r) => r.id === runner);
        if (!run) continue;
        scored++;
        expect(run.earned).toBe(false);
        runner = null;
      }
    }
    expect(scored).toBeGreaterThan(0);
  });
});
