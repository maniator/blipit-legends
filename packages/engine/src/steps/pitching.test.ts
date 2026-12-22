import { describe, expect, it } from "vitest";

import { takeTurn } from "../../takeTurn";
import { batterBrain, isLightBat, isPitchToRunOn, stealNeeds } from "../brains";
import type {
  Game,
  Hand,
  Order,
  PitchFlight,
  Ratings,
  Setup,
  Situation,
  Strategy,
  TeamNow,
  Umpire,
} from "../contract";
import { playerOf } from "../people";
import {
  foulKind,
  guessArrival,
  outsideBy,
  ruleOnCheck,
  swingAt,
  umpireSeesStrike,
} from "../physics";
import { diceFor } from "../random";
import { openSaved, saveGame, startRunning } from "../save";
import { type PitchSeen, ratesOf, TEAM_KINDS, testSetup, throwAtBats } from "../testing";
import { stealChance } from "./forecast";
import { advance, createGame } from "./index";
import { fielding } from "./work";

/* Pitches, swings and calls against real ones. Sources and ranges are in the requirements. */

const setup = testSetup(5);
const between = (value: number, low: number, high: number) => {
  expect(value).toBeGreaterThan(low);
  expect(value).toBeLessThan(high);
};
const at = (pitches: readonly PitchSeen[], balls: number, strikes: number) =>
  pitches.filter((p) => p.balls === balls && p.strikes === strikes);
const share = <T>(list: readonly T[], want: (one: T) => boolean) =>
  list.filter(want).length / list.length;
/** Everyone on both teams with these ratings changed. */
const rated = (change: Partial<Ratings>, who: "pitchers" | "batters"): Setup => {
  const teams = setup.teams.map((team) => ({
    ...team,
    players: Object.fromEntries(
      Object.entries(team.players).map(([id, player]) => {
        const pitches = id === team.startingPitcher || team.bullpen.includes(id);
        const theirs = pitches === (who === "pitchers");
        return [id, theirs ? { ...player, ratings: { ...player.ratings, ...change } } : player];
      }),
    ),
  }));
  return { ...setup, teams: [teams[0]!, teams[1]!] };
};
const all = throwAtBats(setup, 24_000);

describe("pitches", () => {
  it("are in the zone, swung at and hit as often as in the majors", () => {
    // Baseball Savant, 2026: zone swing 66.7%, chase 30.5%, contact 83.9% and 57.1%.
    const rates = ratesOf(all);
    between(rates.zone, 0.455, 0.505);
    between(rates.swing, 0.455, 0.5);
    between(rates.zoneSwing, 0.64, 0.69);
    between(rates.chase, 0.28, 0.33);
    between(rates.zoneContact, 0.815, 0.87);
    between(rates.chaseContact, 0.54, 0.62);
    between(rates.whiff, 0.22, 0.27);
    between(rates.hitBatters, 0.007, 0.014);
  });

  it("lead to real shares of strikeouts, walks and called strikes, for every kind of team", async () => {
    const setups = Object.values(TEAM_KINDS).map((spread) => testSetup(5, { spread }));
    for (const one of [setup, ...setups]) {
      await takeTurn();
      const rates = ratesOf(throwAtBats(one, 12_000));
      // The ranges in the requirements, with three standard errors of luck. Nobody on and no
      // strategy here, which adds a point or two of strikeouts to a whole game's.
      const near = (rate: number, outOf: number, low: number, high: number) => {
        const luck = (share: number) => 3 * Math.sqrt((share * (1 - share)) / outOf);
        between(rate, low - luck(low), high + luck(high));
      };
      near(rates.strikeouts, 12_000, 0.21, 0.25);
      near(rates.looking, 12_000 * rates.strikeouts, 0.21, 0.27);
      near(rates.walks, 12_000, 0.082, 0.095);
      near(rates.calledStrikes, 20_000, 0.3, 0.35);
      between(rates.pitches, 3.75, 4);
    }
  });

  it("follow the count", () => {
    const zone = (balls: number, strikes: number) => ratesOf(at(all, balls, strikes)).zone;
    between(zone(3, 0), 0.58, 0.68);
    between(zone(0, 2), 0.25, 0.37);
    expect(zone(0, 0)).toBeGreaterThan(zone(0, 1));
    expect(zone(0, 1)).toBeGreaterThan(zone(0, 2));
    expect(zone(3, 2)).toBeGreaterThan(zone(2, 2));
    expect(zone(2, 2)).toBeGreaterThan(zone(1, 2));

    const swing = (balls: number, strikes: number) => ratesOf(at(all, balls, strikes)).swing;
    between(swing(0, 0), 0.27, 0.36);
    expect(swing(3, 2)).toBeGreaterThan(swing(2, 2));
    expect(swing(2, 2)).toBeGreaterThan(swing(1, 1));
    expect(swing(1, 1)).toBeGreaterThan(swing(0, 0));
  });

  it("go off the edge ahead in the count, and well off it on 0-2", () => {
    const shown = (balls: number, strikes: number) =>
      share(at(all, balls, strikes), (p) => outsideBy(p.flight.spot) > 0.9);
    between(shown(0, 2), 0.15, 0.32);
    expect(shown(0, 2)).toBeGreaterThan(shown(0, 0) * 2.5);
    expect(shown(3, 1)).toBeLessThan(0.08);
  });

  it("are rarely down the middle when they are called strike three", () => {
    const middle = (pitches: readonly PitchSeen[]) =>
      share(pitches, (p) => outsideBy(p.flight.spot) < -0.5);
    const called = all.filter((p) => p.call === "calledStrike");
    const third = middle(called.filter((p) => p.strikes === 2));
    expect(third).toBeLessThan(0.18);
    expect(third).toBeLessThan(middle(called.filter((p) => p.strikes === 0)));
  });

  it("follow from the last one", () => {
    const pairs = all.slice(1).flatMap((now, i) => {
      const last = all[i]!;
      return last.atBat === now.atBat ? [{ last, now }] : [];
    });
    const kind = "slider";
    const next = (want: (p: PitchSeen) => boolean) =>
      share(
        pairs.filter(({ last }) => want(last)),
        ({ now }) => now.flight.kind === kind,
      );
    const repeat = (call: string) =>
      next((p) => p.flight.kind === kind && p.call === call && p.strikes === 1);
    const other = next((p) => p.flight.kind !== kind && p.strikes === 1);
    expect(repeat("swingingStrike")).toBeGreaterThan(other);
    expect(repeat("foul")).toBeLessThan(other);
    // Up after a low one, down after a high one.
    const height = (low: boolean) => {
      const after = pairs.filter(
        ({ last, now }) =>
          now.strikes < 2 && now.flight.kind === "fastball" && last.flight.spot.y < -0.3 === low,
      );
      return after.reduce((sum, { now }) => sum + now.flight.spot.y, 0) / after.length;
    };
    expect(height(true)).toBeGreaterThan(height(false) + 0.15);
  });

  it("are judged by each strategy in its own way", () => {
    const by = (style: Strategy) => ratesOf(throwAtBats(setup, 12_000, { style }));
    const [balanced, contact, power, patient, aggressive] = [
      by("balanced"),
      by("contact"),
      by("power"),
      by("patient"),
      by("aggressive"),
    ];
    expect(contact.strikeouts).toBeLessThan(balanced.strikeouts - 0.015);
    expect(power.strikeouts).toBeGreaterThan(balanced.strikeouts + 0.015);
    expect(patient.walks).toBeGreaterThan(balanced.walks + 0.02);
    expect(aggressive.walks).toBeLessThan(balanced.walks - 0.015);
    expect(patient.swing).toBeLessThan(balanced.swing - 0.05);
    expect(aggressive.swing).toBeGreaterThan(balanced.swing + 0.05);
  });

  it("are harder to miss for a batter protecting the plate on 0-2", () => {
    // `asked` keeps the computer from giving the sign itself.
    const down = { strikes: 2, asked: ["met", "count02"] };
    const free = ratesOf(throwAtBats(setup, 12_000, down)).strikeouts;
    const told = ratesOf(throwAtBats(setup, 12_000, { ...down, order: "protect" })).strikeouts;
    expect(told).toBeLessThan(free - 0.05);
  });

  it.each([
    ["control", "pitchers", "walks", -1],
    ["movement", "pitchers", "whiff", 1],
    ["velocity", "pitchers", "strikeouts", 1],
    ["contact", "batters", "whiff", -1],
  ] as const)("feel a better %s of %s in the %s", (rating, who, rate, way) => {
    const by = (value: number) => ratesOf(throwAtBats(rated({ [rating]: value }, who), 6000))[rate];
    expect((by(15) - by(-15)) * way).toBeGreaterThan(0.01);
  });

  it.each(["velocity", "control", "movement"] as const)(
    "come to a better result with more %s",
    (rating) => {
      const by = (value: number) => {
        const { strikeouts, walks } = ratesOf(
          throwAtBats(rated({ [rating]: value }, "pitchers"), 8000),
        );
        return strikeouts - walks;
      };
      expect(by(15)).toBeGreaterThan(by(-15) + 0.03);
    },
  );

  it.each(["R", "L"] as const)("are easier on a batter from the other side of a %s arm", (arm) => {
    const by = (bats: Hand) => {
      const teams = setup.teams.map((team) => ({
        ...team,
        players: Object.fromEntries(
          Object.entries(team.players).map(([id, p]) => [id, { ...p, throws: arm, bats }]),
        ),
      }));
      return ratesOf(throwAtBats({ ...setup, teams: [teams[0]!, teams[1]!] }, 10_000)).strikeouts;
    };
    expect(by(arm === "R" ? "L" : "R")).toBeLessThan(by(arm) - 0.02);
  });

  it("get worse from a tired arm, without hitting batters left and right", () => {
    const { teams } = createGame(setup).now;
    const tired = teams.map((team) => ({ ...team, pitches: 105 }));
    const late = ratesOf(throwAtBats(setup, 12_000, { teams: [tired[0]!, tired[1]!] }));
    const fresh = ratesOf(all);
    expect(late.strikeouts).toBeLessThan(fresh.strikeouts - 0.02);
    expect(late.hitBatters).toBeLessThan(0.022);
  });

  it("are left alone on 3-0 with the sign to swing, unless they are good to hit", () => {
    const sees = (x: number) =>
      ({
        ...{ kind: "fastball" as const, seen: { x, y: 0 }, arrives: 0.4 },
        balls: 3,
        strikes: 0,
      }) as const;
    const swings = (x: number) =>
      batterBrain({ ...sees(x), sign: "swing" }, "balanced", 0.4, 0.5, 0).swing;
    expect(swings(0)).toBe(true);
    expect(swings(1)).toBe(false);
  });

  it("are hit harder with more power", () => {
    const by = (power: number) => {
      const hit = throwAtBats(rated({ power }, "batters"), 3000).flatMap((p) => p.launch ?? []);
      return hit.reduce((sum, { speed }) => sum + speed, 0) / hit.length;
    };
    expect(by(15)).toBeGreaterThan(by(-15) + 2);
  });

  it("make batters early on a changeup after a fastball", () => {
    const flight = {
      kind: "changeup" as const,
      ...{ speed: 37.5, arrives: 17 / 37.5 },
      ...{ spot: { x: 0, y: 0 }, seen: { x: 0, y: 0 } },
    };
    const batter = setup.teams[0].players["away-CF"]!.ratings;
    const guess = (last: "fastball" | "changeup") =>
      guessArrival(
        flight,
        batter,
        [{ kind: last, spot: flight.spot, call: "ball" }],
        diceFor(1, 1),
      );
    expect(guess("fastball")).toBeLessThan(guess("changeup"));
  });
});

describe("a call", () => {
  it("is marked wrong exactly when it doesn't match the place", () => {
    for (const { flight, call, correct } of all) {
      const inside = Math.abs(flight.spot.x) <= 1 && Math.abs(flight.spot.y) <= 1;
      if (call === "calledStrike") expect(correct).toBe(inside);
      else if (call === "ball") expect(correct).toBe(!inside);
      else expect(correct).toBe(true);
    }
  });

  it("is only missed near the edges", () => {
    const wrong = all.filter((p) => !p.correct);
    between(wrong.length, 500, 5000);
    expect(Math.max(...wrong.map((p) => Math.abs(outsideBy(p.flight.spot))))).toBeLessThan(0.7);
    expect(share(wrong, (p) => Math.abs(outsideBy(p.flight.spot)) < 0.25)).toBeGreaterThan(0.9);
  });

  it.each(["tight", "average", "wide"] as const)(
    "is missed as often as a %s umpire misses, and in that direction",
    async (zone) => {
      for (const missRate of [50, 70, 90]) {
        await takeTurn();
        const plate: Umpire = { id: "u", name: "U", missRate, zone };
        const umpires = { plate, first: plate, second: plate, third: plate };
        const pitches = throwAtBats({ ...setup, umpires }, 8000);
        expect(Math.abs(ratesOf(pitches).wrongCalls * 1000 - missRate)).toBeLessThan(10);
        const wrong = pitches.filter((p) => !p.correct);
        const widened = share(wrong, (p) => p.call === "calledStrike");
        if (zone === "tight") expect(widened).toBeLessThan(0.35);
        else if (zone === "wide") expect(widened).toBeGreaterThan(0.65);
        else between(widened, 0.4, 0.65);
      }
    },
  );

  it("is right for a pitch down the middle", () => {
    for (let i = 0; i < 2000; i++)
      expect(umpireSeesStrike({ x: 0, y: 0 }, undefined, diceFor(1, i))).toBe(true);
  });
});

describe("a checked swing", () => {
  const checks = all.filter((p) => p.check);
  const wentBy = (reach: number, side: Hand, crew?: Setup["umpires"]) =>
    Array.from({ length: 500 }, (_, i) => ruleOnCheck(reach, side, crew, diceFor(4, i)));

  it("comes about twice in a team's game, and counts about half of the time", () => {
    between(checks.length / all.length, 0.009, 0.018);
    between(
      share(checks, (p) => p.check!.went),
      0.4,
      0.6,
    );
    // They hold up on pitches off the plate.
    expect(share(checks, (p) => outsideBy(p.flight.spot) > 0)).toBeGreaterThan(0.9);
  });

  it("is a strike when he went, and otherwise what the pitch was", () => {
    for (const { call, check } of checks) {
      const held = ["ball", "calledStrike", "hitBatter"].includes(call);
      expect(held).toBe(!check!.went);
    }
    expect(checks.some((p) => p.call === "swingingStrike" && p.strikes === 2)).toBe(true);
  });

  it("is stopped after the batter started, and before the ball would be long gone", () => {
    for (const { check, flight } of checks) {
      between(check!.reach, 0, 1.001);
      between(check!.stops, flight.arrives - 0.25, flight.arrives + 0.1);
    }
  });

  it("is ruled by the umpire down the line only when it is close", () => {
    const by = (side: Hand) => (side === "R" ? "first" : "third");
    for (const side of ["R", "L"] as const) {
      expect(share(wentBy(0.5, side), (r) => r.by === by(side))).toBeGreaterThan(0.9);
      expect(share(wentBy(0.5, side), (r) => r.went)).toBeCloseTo(0.5, 0);
      expect(wentBy(0.95, side).every((r) => r.went && r.by === "plate")).toBe(true);
      expect(wentBy(0.05, side).every((r) => !r.went && r.by === "plate")).toBe(true);
    }
  });

  it("is ruled wrong more often by an umpire who misses more", () => {
    const wrong = (missRate: number) => {
      const one: Umpire = { id: "u", name: "U", missRate, zone: "average" };
      const crew = { plate: one, first: one, second: one, third: one };
      return share(wentBy(0.55, "R", crew), (r) => !r.went);
    };
    expect(wrong(0)).toBe(0);
    expect(wrong(90)).toBeGreaterThan(wrong(40) + 0.05);
  });

  it("never comes from a batter told to take on 3-0", () => {
    const taken = throwAtBats(setup, 3000, { balls: 3, asked: ["met", "count30"], order: "take" });
    const first = taken.filter((p, i) => p.atBat !== taken[i - 1]?.atBat);
    expect(first.length).toBeGreaterThan(2000);
    for (const { call, check } of first) {
      expect(check).toBeNull();
      expect(["ball", "calledStrike", "hitBatter"]).toContain(call);
    }
  });

  it("can be the answer of a person in the batter's seat", () => {
    const answers = new Set<string>();
    for (let seed = 1; seed <= 60; seed++) {
      let game = createGame(testSetup(seed));
      while (game.phase.at !== "flight") game = advance(game, { until: "phase" }).game;
      const { flight } = game.phase;
      const swing = { swing: "check" as const, at: flight.arrives, aim: flight.spot };
      const plate: Game = { ...game, phase: { at: "plate", flight, swing, bunt: false } };
      const { events } = advance(plate, { until: "pitch" });
      expect(events[0]).toMatchObject({ type: "swing", answer: swing });
      const call = events.find((e) => e.type === "call");
      if (call?.type !== "call") throw new Error("no call");
      expect(call.check).not.toBeNull();
      answers.add(call.check!.went ? "went" : "held");
    }
    expect([...answers].sort()).toEqual(["held", "went"]);
  });
});

describe("a foul", () => {
  const fouls = all.filter((p) => p.call === "foul");
  const tips = all.filter((p) => p.call === "foulTip");

  it("comes on 17% to 21% of pitches, and a tip that the catcher holds on 1%", () => {
    // Baseball Savant, 2024: 18.1% and 1.04%.
    between(fouls.length / all.length, 0.17, 0.21);
    between(tips.length / all.length, 0.007, 0.014);
  });

  it("is told apart by where it went", () => {
    const kinds = ["back", "line", "stands", "pop", "foot"] as const;
    for (const kind of kinds)
      expect(share(fouls, (p) => p.foul?.kind === kind)).toBeGreaterThan(0.05);
    for (const { foul } of fouls) {
      expect(Math.abs(foul!.launch.spray)).toBeLessThanOrEqual(180);
      expect(Math.abs(foul!.launch.angle)).toBeLessThanOrEqual(90);
      if (foul!.kind !== "back") expect(foul!.kind).toBe(foulKind(foul!.launch));
    }
    for (const p of all) if (!["foul", "foulTip"].includes(p.call)) expect(p.foul).toBeNull();
  });

  it("is a third strike when it is a tip that is held, and only then", () => {
    const last = (p: PitchSeen) => all[all.indexOf(p) + 1]?.atBat !== p.atBat;
    const third = tips.filter((p) => p.strikes === 2);
    expect(third.length).toBeGreaterThan(20);
    expect(third.every(last)).toBe(true);
    expect(tips.filter((p) => p.strikes < 2).some(last)).toBe(false);
    expect(fouls.some(last)).toBe(false);
  });
});

describe("a foul tip in a game", () => {
  /** A pitch right before the plate, made into a tip by looking for one. */
  const tipped = (change: Partial<Situation>) => {
    for (let pitchNo = 1; pitchNo < 4000; pitchNo++) {
      const fresh = createGame(setup);
      const now = { ...fresh.now, ...change, pitchNo };
      const spot = { x: 0, y: 0 };
      const flight: PitchFlight = { kind: "fastball", speed: 42, arrives: 0.4, spot, seen: spot };
      const swing = {
        swing: true as const,
        at: 0.4,
        aim: { x: 0, y: -0.4 - (pitchNo % 40) * 0.01 },
      };
      const phase = { at: "plate" as const, flight, swing, bunt: false };
      const { events } = advance({ ...fresh, now, phase }, { until: "pitch" });
      if (events.some((e) => e.type === "call" && e.call === "foulTip")) return events;
    }
    throw new Error("no tip");
  };

  it("is live, so a runner who is going keeps going", () => {
    const { batting, teams } = createGame(setup).now;
    const [id, pitcher] = [teams[batting].batting[8]!, teams[batting === 0 ? 1 : 0].fielders.P];
    const bases: Situation["bases"] = [{ id, pitcher, earned: true }, null, null];
    const over = tipped({ bases, going: id, strikes: 2 }).find((e) => e.type === "playOver");
    if (over?.type !== "playOver") throw new Error("not over");
    expect(over.ruling.batter).toBe("strikeout");
    expect(over.steal).toMatchObject({ runner: id });
  });

  it("adds a strike before that", () => {
    const over = tipped({ strikes: 1 }).find((e) => e.type === "playOver");
    expect(over).toMatchObject({ ruling: { batter: null, count: { strikes: 2 } } });
  });
});

describe("a swing", () => {
  const flight: PitchFlight = {
    ...{ kind: "fastball", speed: 42, arrives: 0.4 },
    ...{ spot: { x: 0, y: 0 }, seen: { x: 0, y: 0 } },
  };
  const by = {
    batter: setup.teams[0].players["away-CF"]!.ratings,
    strategy: "balanced",
    strikes: 0,
  } as const;

  it.each([
    ["R", -1],
    ["L", 1],
  ] as const)("from early to late moves the ball across the field, batting %s", (side, pull) => {
    const spray = (late: number) => {
      const hits = Array.from({ length: 400 }, (_, i) =>
        swingAt(
          flight,
          { swing: true, at: flight.arrives + late, aim: { x: 0, y: 0 } },
          { ...by, side, protect: false },
          diceFor(3, i),
        ),
      ).flatMap((r) => (r.hit === "ball" ? [r.launch.spray] : []));
      return hits.reduce((sum, one) => sum + one, 0) / hits.length;
    };
    const across = [-0.006, -0.003, 0, 0.003, 0.006].map((late) => spray(late) * pull);
    expect(across).toEqual([...across].sort((a, b) => b - a));
    expect(across[0]!).toBeGreaterThan(20);
    expect(across[4]!).toBeLessThan(-10);
  });

  it("misses when it is far too early, too late, too high or too wide", () => {
    const miss = (at: number, x: number, y: number) =>
      swingAt(
        flight,
        { swing: true, at, aim: { x, y } },
        { ...by, side: "R", protect: false },
        diceFor(3, 1),
      ).hit;
    expect(miss(0.3, 0, 0)).toBe("miss");
    expect(miss(0.5, 0, 0)).toBe("miss");
    expect(miss(0.4, 0, 1)).toBe("miss");
    expect(miss(0.4, 2, 0)).toBe("miss");
  });

  it("is chosen from what the batter sees, and only held up by where the pitch really goes", () => {
    // Every pitch of a game, with its true place swapped just before the batter chooses.
    let game = createGame(setup);
    let looked = 0;
    let held = 0;
    while (looked < 2000) {
      if (game.phase.at === "final") game = createGame(testSetup(looked));
      if (game.phase.at === "flight") {
        const { flight } = game.phase;
        const other: Game = {
          ...game,
          phase: { at: "flight", flight: { ...flight, spot: { x: 3, y: -3 } } },
        };
        const swing = ({ phase }: Game) => (phase.at === "plate" ? phase.swing : null);
        const mine = swing(advance(game, { until: "phase" }).game)!;
        const theirs = swing(advance(other, { until: "phase" }).game)!;
        // A last look at a pitch that far away makes some hold up, and starts nobody.
        if (mine.swing === true && theirs.swing === "check") {
          expect({ ...theirs, swing: true }).toEqual(mine);
          held++;
        } else if (mine.swing !== "check") expect(theirs).toEqual(mine);
        else expect(theirs).toMatchObject({ at: mine.at, aim: mine.aim });
        looked++;
      }
      game = advance(game, { until: "phase" }).game;
    }
    expect(held).toBeGreaterThan(100);
  });

  it("doesn't come at all on a bunt sign when the pitch is at the eyes", () => {
    const sees = (y: number) => ({
      ...{ kind: "fastball", seen: { x: 0, y }, arrives: 0.4, balls: 0, strikes: 0 },
      sign: "bunt",
    });
    const answer = (y: number) => batterBrain(sees(y) as never, "balanced", 0.4, 0, 0);
    expect(answer(1.2)).toEqual({ swing: false });
    expect(answer(0.8)).toEqual({ swing: "bunt" });
  });
});

describe("the pitches a batter has seen", () => {
  /** A game with a batter still up after at least two pitches. */
  const midCount = (): Game => {
    let game = createGame(setup);
    while (game.phase.at !== "between" || game.now.thrown.length < 2)
      game = advance(game, { until: "phase" }).game;
    return game;
  };

  it("are kept in order, and gone with the next batter", () => {
    let game = createGame(setup);
    let mine: unknown[] = [];
    let up = "";
    for (let pitches = 0; pitches < 200; pitches++) {
      const { events, game: next } = advance(game, { until: "pitch" });
      game = next;
      const pitch = events.find((e) => e.type === "pitch");
      const call = [...events].reverse().find((e) => e.type === "call");
      const over = events.find((e) => e.type === "playOver");
      if (!pitch || !call || !over || pitch.type !== "pitch" || call.type !== "call") continue;
      if (pitch.batter !== up) mine = [];
      up = pitch.batter;
      mine.push({ kind: pitch.flight.kind, spot: pitch.flight.spot, call: call.call });
      const done = over.type === "playOver" && over.ruling.batter !== null;
      const halfOver = events.some((e) => e.type === "halfEnd");
      if (done || halfOver) {
        up = "";
        expect(game.now.thrown).toEqual([]);
      } else expect(game.now.thrown).toEqual(mine);
    }
  });

  it("are forgotten for a pinch hitter and for a new pitcher in the middle of a count", () => {
    const game = midCount();
    const { batting, teams, thrown } = game.now;
    const off = teams[batting];
    const side = batting === 0 ? 1 : 0;
    const orders: Order[] = [
      { do: "substitute", side: batting, out: off.batting[off.up]!, in: off.bench[0]! },
      { do: "changePitcher", side, in: teams[side].bullpen[0]! },
    ];
    for (const order of orders)
      expect(advance(game, { orders: [order], until: "phase" }).game.now.thrown).toEqual([]);
    // Without relievers, somebody from the bench has to pitch.
    const alone = structuredClone(game);
    alone.now.teams[side].bullpen = [];
    const { fielders, bench } = alone.now.teams[side];
    const order: Order = { do: "substitute", side, out: fielders.P, in: bench[0]! };
    expect(advance(alone, { orders: [order], until: "phase" }).game.now).toMatchObject({
      thrown: [],
      teams: { [side]: { fielders: { P: bench[0] } } },
    });
    // Someone else in the lineup changes nothing.
    const later = off.batting[(off.up + 1) % 9]!;
    const swap: Order = { do: "substitute", side: batting, out: later, in: off.bench[0]! };
    const same = advance(game, { orders: [swap], until: "phase" }).game;
    expect(same.now.thrown).toEqual(thrown);
  });

  it("can be followed by a play that an older version saved halfway", () => {
    const start = createGame(setup);
    let game = start;
    while (game.phase.at !== "live" || !game.phase.play.foul)
      game = advance(game.phase.at === "final" ? createGame(testSetup(9)) : game, {
        until: "phase",
      }).game;
    const old = JSON.parse(JSON.stringify(game));
    delete old.phase.pitch.check;
    delete old.phase.pitch.foul;
    const call = (from: Game) =>
      advance(from, { until: "pitch" }).events.find((e) => e.type === "call");
    expect(call(old)).toEqual(call(game));
    expect(call(old)).toMatchObject({ check: null });
  });

  it("come back with a saved game, and one without them is refused", () => {
    const saved = JSON.parse(JSON.stringify(saveGame(startRunning(midCount()))));
    saved.book.next = saved.snapshot.nextEvent;
    const opened = openSaved(saved);
    if (!opened.ok) throw new Error(opened.why);
    expect(opened.running.game.now.thrown).toEqual(midCount().now.thrown);
    const spot = { x: 0, y: 0 };
    const flight = { kind: "fastball", speed: 42, arrives: 0.4, spot, seen: spot };
    const broken: ((now: Record<string, unknown>, saved: Record<string, unknown>) => void)[] = [
      (now) => delete now.thrown,
      (now) => delete now.balls,
      (now) => (now.strikes = 3),
      (now) => (now.outs = 4),
      (now) => (now.style = "wild"),
      (now) => ((now.teams as TeamNow[])[0]!.up = 9),
      (now) => (now.thrown = [{ kind: "fastball" }]),
      (now) => (now.thrown = [{ kind: "knuckleball", spot: { x: 0, y: 0 } }]),
      ...[
        { at: "delivery", plan: { target: spot } },
        { at: "flight", flight: { ...flight, kind: "knuckleball" } },
        { at: "flight", flight: { ...flight, arrives: null } },
        { at: "plate", flight, swing: {} },
        { at: "plate", flight, swing: { swing: true, at: 0.4 } },
        { at: "dead", ruling: { bases: [null, null, null], outs: [], count: {} } },
      ].map((phase) => (_: unknown, { snapshot }: Record<string, unknown>) => {
        (snapshot as Game).phase = phase as never;
      }),
      (_, { setup }) => ((setup as Setup).umpires = { plate: { missRate: 70 } } as never),
      (_, { snapshot }) =>
        ((snapshot as Game).phase = { at: "flight", flight: { spot: { x: 0, y: 0 } } } as never),
    ];
    for (const breaks of broken) {
      const copy = JSON.parse(JSON.stringify(saved));
      breaks(copy.snapshot.now, copy);
      expect(openSaved(copy)).toEqual({ ok: false, why: "damaged" });
    }
  });
});

describe("the computer's runner", () => {
  it("stays put while the batter has the bunt sign", () => {
    const quick = testSetup(3);
    for (const team of quick.teams)
      for (const player of Object.values(team.players)) player.ratings.speed = 20;
    const ready = advance(createGame(quick), { until: "phase" }).game;
    const { batting, teams } = ready.now;
    const id = teams[batting].batting[8]!;
    const pitcher = teams[batting === 0 ? 1 : 0].fielders.P;
    const going = (order: "bunt" | null) => {
      const now: Situation = {
        ...ready.now,
        ...{ order, strikes: 1, bases: [{ id, pitcher, earned: true }, null, null] },
      };
      return advance({ ...ready, now, phase: { at: "between" } }, { until: "phase" }).game.now;
    };
    expect(going(null).going).toBe(id);
    expect(going("bunt")).toMatchObject({ going: null, order: "bunt" });
  });

  it("waits for that pitch in a game too", () => {
    const ready = advance(createGame(testSetup(3)), { until: "phase" }).game;
    const { batting, teams } = ready.now;
    const lineup = teams[batting].batting.map((id) => playerOf(ready.setup, batting, id));
    const [batter, runner] = [lineup[teams[batting].up]!, lineup[8]!];
    const pitcher = playerOf(ready.setup, fielding(ready), teams[fielding(ready)].fielders.P);
    const facts = {
      lightBat: isLightBat(batter, lineup, pitcher),
      quickest: lineup.every(({ ratings }) => ratings.speed <= runner.ratings.speed),
    };
    /** With a manager who asks for just so much less than the chance of this steal. */
    const goes = (toSpare: number, balls: number, strikes: number): boolean => {
      const bases: Situation["bases"] = [
        { id: runner.id, pitcher: pitcher.id, earned: true },
        null,
        null,
      ];
      const now = structuredClone({ ...ready.now, outs: 1, bases, balls, strikes });
      const chance = stealChance({ ...ready, now }, runner.id, 96);
      const computerStealAt = chance - toSpare - stealNeeds(now, 0, facts);
      Object.assign(now.teams[batting].settings, { stealAt: 1, computerStealAt });
      const game: Game = { ...ready, now, phase: { at: "between" } };
      return advance(game, { until: "phase" }).game.now.going === runner.id;
    };
    expect([goes(0.03, 0, 0), goes(0.03, 0, 1), goes(0.03, 1, 0)]).toEqual([false, true, true]);
    expect([goes(0.12, 0, 0), goes(0.12, 3, 1)]).toEqual([true, false]);
  });

  it("wants more to spare on the first pitch, and never goes on three balls", () => {
    const on = (balls: number, strikes: number, toSpare: number) =>
      isPitchToRunOn({ ...createGame(setup).now, balls, strikes }, toSpare);
    expect(on(0, 0, 0.02)).toBe(false);
    expect(on(0, 0, 0.12)).toBe(true);
    expect(on(0, 1, 0.02)).toBe(true);
    expect(on(2, 1, 0)).toBe(true);
    expect(on(1, 0, -0.01)).toBe(false);
    expect(on(3, 1, 0.5)).toBe(false);
  });
});
