import { describe, expect, it } from "vitest";

import type { GameEvent, Launch, LivePlay, Ratings, Setup } from "../contract";
import { readySpot } from "../physics";
import { diceFor } from "../random";
import type { Moment } from "../testing";
import { hitBall, testSetup, typicalLaunch } from "../testing";
import { stepPlay } from "./play";

const setup = testSetup(1);
const ROLLS = 60;
const rolls = (launch: Launch, moment: Moment = {}, teams: Setup = setup) =>
  Array.from({ length: ROLLS }, (_, i) => hitBall(teams, launch, { ...moment, roll: i + 1 }));
const share = <T>(all: readonly T[], is: (one: T) => boolean): number =>
  all.filter(is).length / all.length;
/** Every player on one side gets the same rating. */
const rated = (side: 0 | 1, change: Partial<Ratings>): Setup => {
  const next = structuredClone(setup) as Setup;
  for (const p of Object.values(next.teams[side].players)) Object.assign(p.ratings, change);
  return next;
};
type Hit = ReturnType<typeof hitBall>;
const isOut = ({ over }: Hit) => ["out", "sacrificeFly"].includes(over.ruling.batter!);
const scored = (hit: Hit, base: 1 | 2 | 3) =>
  hit.over.ruling.runs.some((r) => r.id === hit.mates[2 + base]);
const baseOf = (hit: Hit, base: 1 | 2 | 3) =>
  hit.over.after.bases.findIndex((r) => r?.id === hit.mates[2 + base]) + 1;

/** Hard, and right at the shortstop. */
const GROUNDER: Launch = { speed: 40, angle: -6, spray: -15 };
const SINGLE: Launch = { speed: 38, angle: 12, spray: 0 };

describe("weather and the shift", () => {
  it("wind turns a home run into a catch, and a long out into a home run", () => {
    const windy = (z: number): Setup => ({ ...setup, weather: { wind: [0, z], celsius: 22 } });
    const deep: Launch = { speed: 45.5, angle: 30, spray: 0 };
    expect(hitBall(windy(-6), deep).over.ruling.batter).toBe("homeRun");
    expect(hitBall(windy(6), deep).over.ruling.batter).toBe("out");
  });

  it("a warm day carries a ball out that a cold one keeps in", () => {
    const at = (celsius: number): Setup => ({ ...setup, weather: { wind: [0, 0], celsius } });
    const results = [44, 44.5, 45, 45.5, 46, 46.5].map((speed) =>
      [36, 2].map((c) => hitBall(at(c), { speed, angle: 30, spray: 0 }).over.ruling.batter),
    );
    expect(results).toContainEqual(["homeRun", "out"]);
    expect(results).not.toContainEqual(["out", "homeRun"]);
  });

  it("the shift takes a hit away on the pull side and gives one up on the other", () => {
    // The first batter is right-handed.
    const pulled: Launch = { speed: 40, angle: -6, spray: -5 };
    const away: Launch = { speed: 40, angle: -6, spray: 15 };
    const hits = (launch: Launch, shift: boolean) =>
      share(rolls(launch, { shift }), (h) => !isOut(h));
    expect(hits(pulled, true)).toBeLessThan(hits(pulled, false));
    expect(hits(away, true)).toBeGreaterThan(hits(away, false));
  });
});

describe("the defense", () => {
  it("turns two, but takes the sure out at first with the bases empty", () => {
    const two = rolls(GROUNDER, { on: [true, false, false] });
    expect(share(two, ({ over }) => over.ruling.outs.length === 2)).toBeGreaterThan(0.7);
    const none = rolls(GROUNDER);
    expect(share(none, isOut)).toBeGreaterThan(0.85);
  });

  it("goes for second rather than third when there are two to be had", () => {
    const hits = rolls(GROUNDER, { on: [true, true, false] });
    const first = hits.map(({ events }) => events.find((e) => e.type === "threw"));
    const to = (bag: number) => share(first, (e) => e?.type === "threw" && e.to === bag);
    expect(to(2)).toBeGreaterThan(to(3));
  });

  it("comes in late in a close game, and gets more runners at the plate", () => {
    const by = {
      ...({ bats: "R", power: 0, shift: false, outs: 1, bunt: false } as const),
      ...{ onFirst: false, onSecond: false, onThird: true, runMatters: false },
    };
    const depth = (runMatters: boolean) => -readySpot("SS", { ...by, runMatters })[1];
    expect(depth(true)).toBeLessThan(depth(false) - 10);
    const sharp: Launch = { speed: 38, angle: -9, spray: -13 };
    const home = (inning: number) =>
      share(rolls(sharp, { on: [false, false, true], outs: 1, inning }), (h) => scored(h, 3));
    expect(home(9)).toBeLessThan(home(3));
  });

  it("dives, and sometimes leaps", () => {
    const events: GameEvent[] = [];
    for (let seed = 1; seed <= 400; seed++)
      events.push(...hitBall(setup, typicalLaunch(seed, 1, "R"), { roll: seed }).events);
    const lunged = (how: string) =>
      events.filter(
        (e) => (e.type === "fielded" && e.effort === how) || (e.type === "missed" && e.how === how),
      ).length;
    expect(lunged("dive")).toBeGreaterThan(5);
    expect(lunged("leap")).toBeGreaterThan(0);
    // Both kinds of end, and each with a reason.
    const dove = events.filter((e) => e.type === "chose" && e.what === "dive");
    expect(dove.length).toBeGreaterThan(5);
    expect(events.some((e) => e.type === "missed" && e.how === "dive")).toBe(true);
    expect(events.some((e) => e.type === "fielded" && e.effort === "dive")).toBe(true);
  });

  it("passes on a long throw through a middle infielder", () => {
    const gap: Launch = { speed: 47, angle: 23, spray: 20 };
    const hits = rolls(gap, { on: [true, false, false] });
    const relays = ({ events }: Hit) =>
      events.some((e) => e.type === "threw" && typeof e.to === "string");
    expect(share(hits, relays)).toBeGreaterThan(0.6);
  });

  it("holds a ball off the wall to a double", () => {
    const hits = rolls({ speed: 48, angle: 20, spray: 20 });
    expect(share(hits, ({ over }) => over.ruling.batter === "double")).toBeGreaterThan(0.7);
  });

  it("catches foul flies near the field, and lets the ones in the seats go", () => {
    const near = rolls({ speed: 27, angle: 60, spray: 55 });
    expect(share(near, isOut)).toBeGreaterThan(0.8);
    const seats = hitBall(setup, { speed: 40, angle: 40, spray: 62 }).over.ruling;
    expect(seats).toMatchObject({ outs: [], batter: null });
  });

  it("leaves a bunt to the corners, the catcher and the pitcher", () => {
    const bunt: Launch = { speed: 9, angle: -25, spray: -28 };
    const hits = rolls(bunt, { bunt: true, on: [true, false, false] });
    expect(share(hits, ({ over }) => over.ruling.batter === "sacrificeBunt")).toBeGreaterThan(0.4);
    for (const { over } of hits) expect(["P", "C", "1B", "3B"]).toContain(over.fieldedBy);
  });
});

describe("the runners", () => {
  it("score from second on most singles, and nearly always with two outs", () => {
    const from = (outs: number) =>
      share(rolls(SINGLE, { on: [false, true, false], outs }), (h) => scored(h, 2));
    expect(from(0)).toBeGreaterThan(0.4);
    expect(from(2)).toBeGreaterThan(from(0) - 0.01);
    expect(from(2)).toBeGreaterThan(0.85);
  });

  it("tag up on a deep fly, and stay on a shallow one", () => {
    const fly = (speed: number) =>
      share(rolls({ speed, angle: 40, spray: 5 }, { on: [false, false, true] }), (h) =>
        scored(h, 3),
      );
    expect(fly(42)).toBeGreaterThan(0.9);
    expect(fly(30)).toBeLessThan(0.3);
  });

  it("move up from second on a grounder to the right side", () => {
    const right: Launch = { speed: 34, angle: -8, spray: 20 };
    const hits = rolls(right, { on: [false, true, false] });
    expect(share(hits, (h) => baseOf(h, 2) === 3)).toBeGreaterThan(0.6);
  });

  it("are sometimes thrown out from the outfield trying for more", () => {
    // A little of everything, because one ball is either sure to score a runner or sure not to.
    const speeds = [30, 31, 32, 33, 34, 36, 38, 40, 42];
    const caught = (angle: number, on: 1 | 3, outs: number) => {
      const bases = [on === 1, false, on === 3] as const;
      const tries = speeds.flatMap((speed) =>
        [-8, 0, 8].flatMap((spray) =>
          [1, 2, 3, 4, 5, 6].map((roll) =>
            hitBall(setup, { speed, angle, spray }, { on: bases, outs, roll }),
          ),
        ),
      );
      return share(tries, (h) => h.over.ruling.outs.some((o) => o.id === h.mates[2 + on]));
    };
    for (const often of [caught(40, 3, 0), caught(11, 1, 2)]) {
      expect(often).toBeGreaterThan(0);
      expect(often).toBeLessThan(0.3);
    }
  });

  it("freeze on a line drive, so they aren't doubled off every time", () => {
    const hits = rolls({ speed: 38, angle: 11, spray: -15 }, { on: [false, true, false] });
    expect(share(hits, (h) => h.over.ruling.outs.length === 2)).toBeLessThan(0.5);
  });
});

describe("what players know", () => {
  it("doesn't include that a throw is off line, before it gets there", () => {
    const { play } = hitBall(setup, GROUNDER);
    const quiet = { drop: {}, wild: {}, hard: {} };
    while (play.ball.mode !== "thrown") stepPlay(play, quiet, diceFor(1, 1), []);
    const choices = [true, false].map((wild) => {
      const one = structuredClone(play) as LivePlay;
      if (one.ball.mode === "thrown") one.ball.wild = wild;
      for (let i = 0; i < 6; i++) stepPlay(one, quiet, diceFor(1, 1), []);
      return one.intents;
    });
    expect(choices[0]).toEqual(choices[1]);
  });
});

describe("the scorer", () => {
  const HOMER: Launch = { speed: 48, angle: 28, spray: 0 };
  const runs = (moment: Moment) => hitBall(setup, HOMER, moment);

  it("calls a dropped foul fly an error, and remembers it for this batter", () => {
    const pop: Launch = { speed: 27, angle: 60, spray: 55 };
    for (let roll = 1; roll < 3000; roll++) {
      const { over, after } = hitBall(setup, pop, { roll });
      if (over.errors.length === 0) continue;
      expect(over.ruling).toMatchObject({ outs: [], batter: null, count: { strikes: 1 } });
      expect(over.errors).toHaveLength(1);
      expect(after.now).toMatchObject({ spared: true, missedOuts: 0 });
      return;
    }
    throw new Error("Never dropped");
  });

  it("doesn't charge the pitcher for a batter who should have been out", () => {
    const one = runs({ on: [true, false, false], spared: true });
    const [runner, batter] = one.over.ruling.runs;
    expect(runner).toMatchObject({ id: one.mates[3], earned: true, battedIn: true });
    expect(batter).toMatchObject({ id: one.over.batter, earned: false, battedIn: true });
    expect(one.after.now).toMatchObject({ spared: false, missedOuts: 1 });
    expect(runs({}).over.ruling.runs).toMatchObject([{ earned: true }]);
  });

  it("charges nobody when that would have been the third out", () => {
    const { over } = runs({ on: [true, true, false], outs: 2, spared: true });
    expect(over.ruling.runs.map((r) => r.earned)).toEqual([false, false, false]);
  });

  it("forgets the drop when the batter makes an out after all", () => {
    const { after } = hitBall(setup, GROUNDER, { spared: true });
    expect(after.now).toMatchObject({ outs: 1, spared: false, missedOuts: 0 });
  });

  it("gives a run batted in on a groundout, but not on a double play", () => {
    const slow: Launch = { speed: 30, angle: -8, spray: 12 };
    const one = rolls(slow, { on: [false, false, true] }).find(
      (h) => isOut(h) && h.over.ruling.runs.length === 1,
    )!;
    expect(one.over.ruling.runs).toMatchObject([{ battedIn: true, earned: true }]);
    const two = rolls(GROUNDER, { on: [true, false, true] }).find(
      ({ over }) => over.ruling.outs.length === 2 && over.ruling.runs.length === 1,
    )!;
    expect(two.over.ruling.runs).toMatchObject([{ battedIn: false }]);
  });

  it("charges an error, and no earned run, to a batter let on by a bobble", () => {
    const letOn = rolls(GROUNDER, { on: [false, false, true], outs: 2 }).find(
      ({ over }) => over.ruling.batter === "error" && over.ruling.runs.length === 1,
    )!;
    expect(letOn.over.ruling.runs).toMatchObject([{ earned: false, battedIn: false }]);
    expect(letOn.over.after.bases.find((r) => r?.id === letOn.over.batter)).toMatchObject({
      earned: false,
    });
  });
});

describe("ratings", () => {
  const launches = Array.from({ length: 260 }, (_, i) => typicalLaunch(i + 1, 3, "R"));
  const outs = (teams: Setup) =>
    launches.filter((launch, i) => isOut(hitBall(teams, launch, { roll: i + 1 }))).length;
  const { batting } = hitBall(setup, SINGLE).over;
  const defense = batting === 0 ? 1 : 0;

  it("better gloves turn more balls into outs", () => {
    const [poor, plain, good] = [-20, 0, 20].map((fielding) => outs(rated(defense, { fielding })));
    expect(plain!).toBeGreaterThan(poor!);
    expect(good!).toBeGreaterThan(plain!);
  });

  it("faster legs beat out more of them", () => {
    const [slow, fast] = [-20, 20].map((speed) => outs(rated(batting, { speed })));
    expect(fast!).toBeLessThan(slow!);
  });
});
