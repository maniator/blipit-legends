import { describe, expect, it } from "vitest";

import type { FielderNow, GameEvent, LivePlay, OnBase, RunnerNow, Situation } from "../contract";
import { BAG_AT, ballAt, battedPath, landingOf, LEG, restTick } from "../physics";
import { diceFor } from "../random";
import { advance, createGame } from "../steps";
import { testSetup } from "../testing";
import { errorsIn, isPlayOver, type PlayFact, ruleOnPlay, tickPlay } from "./index";

const RULES = { innings: 9, extraInningRunner: true };
const nobodyErrs = { drop: {}, wild: {}, hard: {} };
const dice = diceFor(1, 1);

const fielder = (spot: FielderNow["spot"], x: number, z: number): FielderNow => ({
  ...{ id: spot, spot, x, z, vx: 0, vz: 0, speed: 6.5, arm: 34, busyUntil: 0, ran: 0, lunge: null },
});
const runner = (id: string, from: 0 | 1 | 2 | 3, along = from * LEG): RunnerNow => ({
  ...{
    id,
    from,
    touched: from,
    along,
    pace: 0,
    speed: 8,
    starts: 0,
    mustReturn: false,
    done: null,
  },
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
  ...{ landing: null, foul: false },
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
const landing = ballAt(battedPath(fly, 0), battedPath(fly, 0).lands - 1);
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
    run(p, 215);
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
    p.runners[0]!.speed = 3;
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

  const wild = (tick: number) => ({
    ...{ id: "CF", tick, how: "throw" as const, inAir: false, effort: "routine" as const },
  });

  it("leaves a run alone that was nearly in when a throw got away, and not one the throw let in", () => {
    const at = (home: number) =>
      rule(
        play({
          scored: [{ id: "r2", tick: home }],
          errors: [wild(300)],
          runners: [done(runner("r2", 2), 4, "scored"), done(runner("b", 0), 2)],
          reached: [reach("b", 1, 210), reach("b", 2, 420), reach("r2", 3, 190)],
        }),
        situation({ bases: [null, on("r2"), null] }),
      );
    expect(at(335)).toMatchObject({ batter: "single", runs: [{ earned: true, battedIn: true }] });
    expect(at(480)).toMatchObject({ batter: "single", runs: [{ earned: false, battedIn: false }] });
  });

  it("calls a fly only an out when the run came in on a wild throw", () => {
    const at = (home: number) =>
      rule(
        play({
          caught: true,
          scored: [{ id: "r2", tick: home }],
          errors: [wild(400)],
          outs: [{ id: "b", how: "caught", credit: ["CF"], at: null, tick: 200 }],
          runners: [done(runner("r2", 2), 4, "scored"), done(runner("b", 0), 0, "out")],
        }),
        situation({ bases: [null, on("r2"), null] }),
      ).batter;
    expect(at(600)).toBe("out");
    expect(at(300)).toBe("sacrificeFly");
  });

  it("calls it an error when a wild throw let the batter reach, whoever is tagged after that", () => {
    const p = play({
      firstUp: "SS",
      errors: [{ ...wild(150), id: "SS" }],
      outs: [{ id: "r3", how: "tag", credit: ["RF", "C"], at: null, tick: 370 }],
      runners: [done(runner("r3", 3), 3, "out"), done(runner("b", 0), 1)],
      reached: [reach("b", 1, 208)],
      fielders: [fielder("SS", 0, -40)],
    });
    expect(rule(p, situation({ bases: [null, null, on("r3")] })).batter).toBe("error");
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
      errors: [{ id: "CF", tick: 175, how: "drop", inAir: false, effort: "routine" }],
      runners: [done(runner("b", 0), 1)],
      reached: [reach("b", 1, 205)],
    });
    expect(rule(p, situation({})).batter).toBe("single");
    // The same bobble with the batter on second costs a base.
    p.reached.push(reach("b", 2, 400));
    p.runners[0]!.touched = 2;
    expect(rule(p, situation({})).batter).toBe("single");
  });

  it("gives a hit, not an error, when a chance that took a dive is bobbled", () => {
    const p = play({
      firstUp: "CF",
      fielders: [fielder("CF", 0, -90)],
      errors: [{ id: "CF", tick: 60, how: "drop", inAir: true, effort: "dive" }],
      runners: [done(runner("b", 0), 2)],
      reached: [reach("b", 1, 205), reach("b", 2, 400)],
    });
    // Nor does it cost the batter the second base he took on it.
    expect(rule(p, situation({})).batter).toBe("double");
    expect(errorsIn(p, "double")).toEqual([]);
  });
});

describe("a dive", () => {
  const liner = { speed: 26, angle: 9, spray: 0 };
  const path = battedPath(liner, 0);
  const at = ballAt(path, 52);
  const dive = (away: number) =>
    play({
      ball: { mode: "batted", path },
      launch: liner,
      fielders: [fielder("SS", at.x + away, at.z)],
      runners: [runner("b", 0)],
      firstUp: null,
      handled: [],
      intents: { b: { do: "advance" } },
    });
  const until = (p: LivePlay, tick: number) => run(p, tick - p.tick);

  it("reaches what a standing fielder can't", () => {
    const standing = dive(1.5);
    expect(until(standing, 57).some((f) => f.type === "fielded")).toBe(false);
    const p = dive(1.5);
    until(p, 44);
    p.intents.SS = { do: "dive", to: [at.x, at.z] };
    expect(until(p, 57)).toContainEqual(
      expect.objectContaining({ type: "fielded", by: "SS", inAir: true, effort: "dive" }),
    );
    expect(p.fielders[0]!.busyUntil).toBeGreaterThan(p.tick + 20);
  });

  it("doesn't undo a throw ordered on the way, and isn't repeated after a drop", () => {
    const p = dive(1.5);
    until(p, 44);
    p.intents.SS = { do: "dive", to: [at.x, at.z] };
    until(p, 46);
    p.control.SS = { tick: 46, intent: { do: "throw", to: 2 } };
    expect(until(p, 57).some((f) => f.type === "fielded")).toBe(true);
    expect(p.control.SS).toMatchObject({ intent: { do: "throw" } });

    const q = dive(1.5);
    until(q, 44);
    q.control.SS = { tick: 44, intent: { do: "dive", to: [at.x, at.z] } };
    q.intents.SS = q.control.SS.intent;
    const facts: PlayFact[] = [];
    while (q.tick < 120) tickPlay(q, { drop: { SS: 9 }, wild: {}, hard: {} }, dice, facts);
    expect(facts.filter((f) => f.type === "misplayed").length).toBeGreaterThan(0);
    expect(q.control).toEqual({});
    expect(q.fielders[0]!.lunge).toBeNull();
  });

  it("that comes up empty leaves a trace, is no error, and takes time to get up from", () => {
    const p = dive(6);
    until(p, 44);
    p.control.SS = { tick: 44, intent: { do: "dive", to: [at.x, at.z] } };
    p.intents.SS = p.control.SS.intent;
    const facts = until(p, 72);
    expect(facts.filter((f) => f.type === "missed")).toMatchObject([{ by: "SS", how: "dive" }]);
    expect(p.errors).toEqual([]);
    expect(p.control).toEqual({});
    expect(p.fielders[0]!.busyUntil).toBeGreaterThan(80);
  });
});

describe("a ball hit into foul ground", () => {
  const pop = { speed: 28, angle: 60, spray: 60 };
  const path = battedPath(pop, 0);
  const [x, z] = landingOf(path);
  const popUp = (fielders: FielderNow[]) =>
    play({
      ball: { mode: "batted", path },
      launch: pop,
      foul: true,
      fielders,
      runners: [runner("r1", 1), runner("b", 0)],
      firstUp: null,
      handled: [],
      intents: { b: { do: "advance" }, r1: { do: "advance" } },
    });
  const now = situation({ bases: [on("r1"), null, null] });
  const ruled = (p: LivePlay, count: { balls: number; strikes: number } | null) =>
    ruleOnPlay(p, now, RULES, "b", count, null, "P");

  it("is an out when it is caught", () => {
    const p = popUp([fielder("1B", x, z)]);
    run(p, 600);
    expect(p.outs).toMatchObject([{ id: "b", how: "caught" }]);
    expect(ruled(p, null)).toMatchObject({ batter: "out" });
  });

  it("is only a strike when nobody gets there, and everyone goes back", () => {
    const p = popUp([fielder("SS", -10, -45)]);
    expect(run(p, 600)).toContainEqual(expect.objectContaining({ type: "ballOver", how: "foul" }));
    expect(ruled(p, { balls: 1, strikes: 1 })).toEqual({
      ...{ outs: [], runs: [], batter: null },
      ...{ bases: now.bases, count: { balls: 1, strikes: 1 } },
    });
    expect(errorsIn(p, null)).toEqual([]);
  });

  it("is a strike and an error when it is dropped", () => {
    const p = popUp([fielder("1B", x, z)]);
    const facts: PlayFact[] = [];
    while (!isPlayOver(p, facts))
      tickPlay(p, { drop: { "1B": 2 }, wild: {}, hard: {} }, dice, facts);
    expect(p.over).toBe("foul");
    expect(errorsIn(p, null)).toMatchObject([{ id: "1B", effort: "routine" }]);
  });
});

describe("a ball off the wall", () => {
  it("can't be caught for an out", () => {
    // Low and hard to left: it gets to the wall before the ground.
    const path = [20, 21, 22, 23, 24, 25, 26]
      .flatMap((angle) => [40, 41, 42, 43, 44, 45].map((speed) => ({ speed, angle, spray: -44 })))
      .map((launch) => battedPath(launch, 0))
      .find((p) => !p.leaves && ballAt(p, p.lands).height > 0.3)!;
    expect(ballAt(path, Math.floor(path.lands) - 1).landed).toBe(false);
    expect(ballAt(path, Math.ceil(path.lands)).landed).toBe(true);
    expect(ballAt(path, restTick(path)).height).toBe(0);
  });
});

describe("over many games", () => {
  const games: GameEvent[][] = [];
  const isExtra = (e: GameEvent) => e.type === "halfStart" && e.inning > 9;
  // At least 25 games, and on until three have gone to extra innings.
  for (let seed = 1; seed <= 25 || games.filter((g) => g.some(isExtra)).length < 3; seed++) {
    if (seed > 200) throw new Error("Hardly any game goes to extra innings");
    games.push(advance(createGame(testSetup(seed, { spread: 20 })), { until: "final" }).events);
  }
  const plays = games.flat().flatMap((e) => (e.type === "playOver" ? [e] : []));

  it("there are hit batters and pitches that get away", () => {
    const results = new Set(plays.map((p) => p.ruling.batter));
    expect(results).toContain("hitByPitch");
    expect(plays.some((p) => p.away === "wildPitch")).toBe(true);
  });

  it("nobody is charged an error that cost nothing", () => {
    for (const p of plays)
      if (p.errors.length > 0 && p.ruling.batter === "out")
        expect(p.after.bases.some(Boolean) || p.ruling.runs.length > 0).toBe(true);
  });

  it("a runner starts on second in extra innings, and that run isn't earned", () => {
    const extra = games.flat().filter(isExtra);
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
