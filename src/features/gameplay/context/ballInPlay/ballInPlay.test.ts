/** The stages of the ball-in-play model, one at a time, with paired seeds for each comparison. */
import { Hit } from "@shared/constants/hitTypes";
import { AVERAGE_FIELDING } from "@shared/utils/fielding";
import { readdirSync, readFileSync } from "fs";
import { join } from "path";
import { describe, expect, it } from "vitest";

import { makeState } from "@test/testHelpers";

import type { BattedBallType } from "../pitchSimulation";
import type { DefenderInput, Fielder } from "./defense";
import { baseRunningTime, runningTime, setDefense, sprintSpeed } from "./defense";
import { describePlay } from "./describePlay";
import { distanceToBase, FIELD_POSITIONS, isWarningTrack, startingSpot } from "./field";
import { flyBall } from "./flight";
import type { LaunchOptions } from "./launch";
import { launchBall } from "./launch";
import { buildPlayInput } from "./playInput";
import { cosDeg, sinDeg } from "./playMath";
import { createStream, rollBell } from "./playRng";
import { choosesInfieldThrow, choosesLeadForce, choosesToDive, takesExtraBase } from "./policy";
import type { BallInPlayInput, PlayResult } from "./resolveBallInPlay";
import { resolveBallInPlay } from "./resolveBallInPlay";
import { describeWeather, NEUTRAL_WEATHER, weatherForSeed } from "./weather";

const SAMPLE = 1500;

const situation = {
  batterSide: "R",
  shift: false,
  outs: 0,
  runnerOnFirst: false,
  runnerOnSecond: false,
} as const;

const LINEUP_POSITIONS = ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"];

const makeDefense = ({ fielding = AVERAGE_FIELDING, speedMod = 0 } = {}): Fielder[] =>
  setDefense({
    ...situation,
    lineup: LINEUP_POSITIONS.map(
      (position): DefenderInput => ({ playerId: `f-${position}`, position, speedMod, fielding }),
    ),
    pitcher: { playerId: "f-P", position: "P", speedMod, fielding },
  });

const makeInput = (overrides: Partial<BallInPlayInput> = {}): BallInPlayInput => ({
  contact: "line_drive",
  batter: { id: "batter", from: 0, sprint: 27 },
  batterSide: "R",
  batterPowerMod: 0,
  pitcherVelocityMod: 0,
  strategy: "balanced",
  outs: 0,
  runners: [],
  defense: makeDefense(),
  weather: NEUTRAL_WEATHER,
  playSeed: 1,
  ...overrides,
});

const CONTACTS: BattedBallType[] = [
  "pop_up",
  "weak_grounder",
  "hard_grounder",
  "line_drive",
  "medium_fly",
  "deep_fly",
];

/** The same balls, hit in a different situation. */
const playMany = (
  overrides: Partial<BallInPlayInput>,
  contacts = CONTACTS,
  plays = SAMPLE,
): PlayResult[] =>
  Array.from({ length: plays }, (_, i) =>
    resolveBallInPlay(
      makeInput({ contact: contacts[i % contacts.length], playSeed: i * 7919 + 13, ...overrides }),
    ),
  );

const count = (plays: PlayResult[], wanted: (play: PlayResult) => boolean): number =>
  plays.filter(wanted).length;

const isHit = (play: PlayResult): boolean => play.hit !== null;

describe("the arithmetic", () => {
  it("matches the built-in sine and cosine", () => {
    for (let degrees = -400; degrees <= 400; degrees += 3.7) {
      const radians = (degrees * Math.PI) / 180;
      expect(sinDeg(degrees)).toBeCloseTo(Math.sin(radians), 6);
      expect(cosDeg(degrees)).toBeCloseTo(Math.cos(radians), 6);
    }
  });

  it("uses no function that differs between browsers", () => {
    const sources = readdirSync(__dirname).filter((f) => /\.ts$/.test(f) && !f.includes(".test."));
    expect(sources.length).toBeGreaterThan(10);
    for (const file of sources) {
      const code = readFileSync(join(__dirname, file), "utf-8").replace(/\/\*[\s\S]*?\*\//g, "");
      const used = [...code.matchAll(/Math\.(\w+)/g)].map((m) => m[1]);
      const exact = ["sqrt", "min", "max", "abs", "floor", "round", "imul"];
      expect(used.filter((name) => !exact.includes(name))).toEqual([]);
      expect(code).not.toContain("**");
    }
  });

  it("rolls a bell curve around zero", () => {
    const roll = createStream(5);
    const rolls = Array.from({ length: 20_000 }, () => rollBell(roll));
    const mean = rolls.reduce((a, b) => a + b, 0) / rolls.length;
    const variance = rolls.reduce((a, b) => a + (b - mean) * (b - mean), 0) / rolls.length;
    expect(mean).toBeCloseTo(0, 1);
    expect(variance).toBeCloseTo(1, 1);
  });
});

describe("where the ball goes", () => {
  const meanAngle = (overrides: Partial<LaunchOptions>): number => {
    let total = 0;
    for (let i = 0; i < SAMPLE; i++) {
      total += launchBall(
        {
          contact: "hard_grounder",
          batterSide: "R",
          batterPowerMod: 0,
          pitcherVelocityMod: 0,
          strategy: "balanced",
          ...overrides,
        },
        createStream(i),
      ).angle;
    }
    return total / SAMPLE;
  };

  it("right-handers pull toward left field and left-handers toward right", () => {
    expect(meanAngle({ batterSide: "R" })).toBeLessThan(-5);
    expect(meanAngle({ batterSide: "L" })).toBeGreaterThan(5);
  });

  it("power hitters pull more, and contact swings use the whole field", () => {
    expect(meanAngle({ batterPowerMod: 20 })).toBeLessThan(meanAngle({}));
    expect(meanAngle({ strategy: "contact" })).toBeGreaterThan(meanAngle({}));
  });

  it("batters are late on fastballs and early on changeups", () => {
    const fastball = meanAngle({ pitch: { pitchType: "fastball" } });
    expect(meanAngle({ pitch: { pitchType: "changeup" } })).toBeLessThan(fastball - 3);
  });

  it("inside pitches are pulled and outside pitches go the other way", () => {
    // Inside to a right-hander is the third-base side.
    const inside = meanAngle({ pitch: { location: { x: -0.8, y: 0 } } });
    const outside = meanAngle({ pitch: { location: { x: 0.8, y: 0 } } });
    expect(inside).toBeLessThan(outside - 6);
    const leftyInside = meanAngle({ batterSide: "L", pitch: { location: { x: 0.8, y: 0 } } });
    const leftyOutside = meanAngle({ batterSide: "L", pitch: { location: { x: -0.8, y: 0 } } });
    expect(leftyInside).toBeGreaterThan(leftyOutside + 6);
  });
});

describe("how far it flies", () => {
  const drive = { exitVelocityMph: 100, launchAngle: 28, angle: 0 };

  it("a 100 mph drive at 28 degrees goes about 390 to 410 feet", () => {
    const { distance } = flyBall({ ...drive, exitVelocityMph: 100 });
    expect(distance).toBeGreaterThan(380);
    expect(distance).toBeLessThan(415);
  });

  it("wind and warm air carry it", () => {
    const softer = { ...drive, exitVelocityMph: 94 };
    const calm = flyBall(softer).distance;
    const out = flyBall(softer, { ...NEUTRAL_WEATHER, windMph: 10 }).distance;
    const inward = flyBall(softer, { temperatureF: 72, windMph: 10, windTowardDeg: 180 }).distance;
    expect(out).toBeGreaterThan(calm + 10);
    expect(inward).toBeLessThan(calm - 10);
    const hot = flyBall(softer, { ...NEUTRAL_WEATHER, temperatureF: 95 }).distance;
    const cold = flyBall(softer, { ...NEUTRAL_WEATHER, temperatureF: 48 }).distance;
    expect(hot).toBeGreaterThan(calm);
    expect(cold).toBeLessThan(calm);
  });

  it("a ball over the short porch leaves the park and the same ball to center does not", () => {
    const fly = { exitVelocityMph: 98, launchAngle: 28, angle: 43 };
    expect(flyBall(fly).clearsWall).toBe(true);
    expect(flyBall({ ...fly, angle: 0 }).clearsWall).toBe(false);
  });

  it("time only moves forward along the path", () => {
    for (const { flight } of playMany({}).slice(0, 300)) {
      flight.path.forEach((point, i) => {
        if (i > 0) expect(point.t).toBeGreaterThanOrEqual(flight.path[i - 1].t);
      });
    }
  });
});

describe("the defense", () => {
  it("always has nine different positions, whatever the lineup says", () => {
    const roll = createStream(99);
    const labels = [...LINEUP_POSITIONS, "P", "SP", "RP", "", "UTIL", "SS", "SS"];
    for (let i = 0; i < 500; i++) {
      const lineup = Array.from({ length: Math.floor(roll() * 11) }, (_, slot) => ({
        playerId: `p${slot}`,
        position: labels[Math.floor(roll() * labels.length)],
        speedMod: 0,
      }));
      const defense = setDefense({ ...situation, lineup, pitcher: null });
      expect(defense.map((f) => f.position)).toEqual(FIELD_POSITIONS);
      const named = defense.filter((f) => f.playerId).map((f) => f.playerId);
      expect(new Set(named).size).toBe(named.length);
    }
  });

  it("never puts the designated hitter in the field", () => {
    expect(makeDefense().some((f) => f.playerId === "f-DH")).toBe(false);
  });

  it("a player out of position is a worse fielder", () => {
    const player = { playerId: "utility", speedMod: 0, fielding: 60 };
    const at = (position: string) =>
      setDefense({ ...situation, lineup: [{ ...player, position }], pitcher: null }).find(
        (f) => f.playerId === "utility",
      )!;
    expect(at("SS").glove).toBeGreaterThan(at("UTIL").glove);
  });

  it("a substitute away from their own position is a worse fielder, unless between outfield spots", () => {
    const gloveAt = (position: string, naturalPosition?: string) =>
      setDefense({
        ...situation,
        lineup: [{ playerId: "sub", position, naturalPosition, speedMod: 0, fielding: 60 }],
        pitcher: null,
      }).find((f) => f.playerId === "sub")!.glove;
    expect(gloveAt("SS", "LF")).toBeLessThan(gloveAt("SS", "SS"));
    expect(gloveAt("CF", "RF")).toBe(gloveAt("CF"));
  });

  it("every point of fielding counts, from 0 to 100", () => {
    const glove = (fielding: number) => makeDefense({ fielding })[0].glove;
    expect(glove(5)).toBeGreaterThan(glove(0));
    expect(glove(100)).toBeGreaterThan(glove(95));
  });

  it("the shift moves infielders to the pull side and leaves the outfield alone", () => {
    const spot = (position: "2B" | "SS" | "CF", batterSide: "R" | "L", shift: boolean) =>
      startingSpot(position, { ...situation, batterSide, shift });
    expect(spot("SS", "L", true).x).toBeGreaterThan(spot("SS", "L", false).x);
    expect(spot("2B", "R", true).x).toBeLessThan(spot("2B", "R", false).x);
    expect(spot("CF", "L", true)).toEqual(spot("CF", "L", false));
  });

  it("runners pick up speed, and a burner beats a slow runner to first", () => {
    expect(runningTime(0, 27)).toBe(0);
    expect(baseRunningTime(90, sprintSpeed(20))).toBeLessThan(
      baseRunningTime(90, sprintSpeed(-20)) - 0.3,
    );
  });
});

describe("choices", () => {
  it("outfielders gamble on a dive less often with runners on", () => {
    const chance = { outfielder: true, stretch: 0.6, outs: 1 };
    expect(choosesToDive({ ...chance, runnersOn: false })).toBe(true);
    expect(choosesToDive({ ...chance, runnersOn: true })).toBe(false);
    expect(choosesToDive({ ...chance, outfielder: false, runnersOn: true })).toBe(true);
  });

  it("aggressive teams take a base that patient teams don't", () => {
    const chance = { margin: 0.2, outs: 1, base: 4 };
    expect(takesExtraBase({ ...chance, strategy: "aggressive" })).toBe(true);
    expect(takesExtraBase({ ...chance, strategy: "patient" })).toBe(false);
  });

  it("nobody runs into a throw that beats them", () => {
    expect(takesExtraBase({ margin: -0.05, strategy: "aggressive", outs: 1, base: 2 })).toBe(false);
  });

  it("the defense forces the runner at home, at second, or wherever is surest with two outs", () => {
    const forces = [
      { base: 4, margin: 0.5 },
      { base: 2, margin: 0.2 },
      { base: 3, margin: 0.9 },
    ];
    expect(choosesLeadForce(forces, { outs: 0, closeToHome: true })?.base).toBe(4);
    expect(choosesLeadForce(forces, { outs: 0, closeToHome: false })?.base).toBe(2);
    expect(choosesLeadForce(forces, { outs: 2, closeToHome: true })?.base).toBe(3);
  });

  it("infielders go for two, take the sure out, or hold the ball", () => {
    const grounder = { outs: 0, marginAtFirst: 0.5, marginOnLead: 0.1, doublePlayLikely: false };
    expect(choosesInfieldThrow({ ...grounder, doublePlayLikely: true })).toBe("lead");
    expect(choosesInfieldThrow(grounder)).toBe("first");
    expect(choosesInfieldThrow({ ...grounder, marginAtFirst: -1, marginOnLead: -1 })).toBe("none");
    expect(choosesInfieldThrow({ ...grounder, outs: 2, marginOnLead: 0.9 })).toBe("lead");
  });
});

describe("who fields the ball", () => {
  const plays = playMany({}, CONTACTS, 6000);
  const fieldedBy = (position: string, outcome: string) =>
    count(plays, (p) => p.outcome === outcome && p.fielded?.fielder.position === position);

  it("the middle infielders share the pop-ups", () => {
    const [short, second] = [fieldedBy("SS", "fly_out"), fieldedBy("2B", "fly_out")];
    expect(second).toBeGreaterThan(short * 0.6);
    expect(short).toBeGreaterThan(second * 0.6);
  });

  it("the pitcher makes far fewer ground outs than any infielder", () => {
    for (const position of ["1B", "2B", "3B", "SS"]) {
      expect(fieldedBy("P", "ground_out")).toBeLessThan(fieldedBy(position, "ground_out") * 0.6);
    }
  });
});

describe("players' ratings decide plays", () => {
  it("better gloves make fewer errors and allow fewer hits", () => {
    const good = playMany({ defense: makeDefense({ fielding: 85 }) });
    const bad = playMany({ defense: makeDefense({ fielding: 35 }) });
    const errors = (plays: PlayResult[]) => count(plays, (p) => p.error !== null);
    expect(errors(bad)).toBeGreaterThan(errors(good) * 2);
    expect(count(good, isHit)).toBeLessThan(count(bad, isHit));
  });

  it("faster fielders allow fewer hits", () => {
    const fast = playMany({ defense: makeDefense({ speedMod: 20 }) });
    const slow = playMany({ defense: makeDefense({ speedMod: -20 }) });
    expect(count(fast, isHit)).toBeLessThan(count(slow, isHit));
  });

  it("power hitters hit more home runs", () => {
    const homers = (batterPowerMod: number) =>
      count(playMany({ batterPowerMod }, ["deep_fly"]), (p) => p.hit === Hit.Homerun);
    expect(homers(20)).toBeGreaterThan(homers(-20) * 1.15);
  });

  it("fast batters beat out more grounders and stretch more triples", () => {
    const run = (sprint: number) => playMany({ batter: { id: "batter", from: 0, sprint } });
    const [fast, slow] = [run(30), run(24.5)];
    const infieldHits = (plays: PlayResult[]) =>
      count(
        plays,
        (p) => isHit(p) && p.fielded !== null && !p.fielded.fielder.position.endsWith("F"),
      );
    const triples = (plays: PlayResult[]) => count(plays, (p) => p.hit === Hit.Triple);
    expect(infieldHits(fast)).toBeGreaterThan(infieldHits(slow));
    expect(triples(fast)).toBeGreaterThan(triples(slow));
  });

  it("aggressive runners score from second on a single more often than patient ones", () => {
    const runners = [{ id: "r2", from: 2 as const, sprint: 27 }];
    const scored = (strategy: "aggressive" | "patient") =>
      count(
        playMany({ strategy, runners }, ["line_drive"]),
        (p) => p.hit === Hit.Single && p.moves[0].to === 4,
      );
    expect(scored("aggressive")).toBeGreaterThan(scored("patient"));
  });
});

describe("scoring rules", () => {
  const bases = (...from: Array<1 | 2 | 3>) =>
    from.map((base) => ({ id: `r${base}`, from: base, sprint: 27 }));

  const find = (
    overrides: Partial<BallInPlayInput>,
    contacts: BattedBallType[],
    wanted: (play: PlayResult) => boolean,
  ): PlayResult => {
    const play = playMany(overrides, contacts, 4000).find(wanted);
    if (!play) throw new Error("No such play in the sample");
    return play;
  };

  it("infield fly: the batter is out and the runners stay, with fewer than two outs", () => {
    const play = find({ runners: bases(1, 2) }, ["pop_up"], (p) => p.infieldFly);
    expect(play.outsRecorded).toBe(1);
    expect(play.moves.slice(0, 2).map((m) => m.to)).toEqual([2, 1]);
    const never = (overrides: Partial<BallInPlayInput>) =>
      count(playMany(overrides, ["pop_up"]), (p) => p.infieldFly);
    expect(never({ runners: bases(1, 2), outs: 2 })).toBe(0);
    expect(never({ runners: bases(1) })).toBe(0);
    expect(never({ runners: bases(2, 3) })).toBe(0);
  });

  it("only a ball that reaches the warning track can hop the wall", () => {
    const hops = playMany({}, ["line_drive", "deep_fly"], 6000).filter((p) => p.groundRule);
    expect(hops.length).toBeGreaterThan(5);
    for (const { fielded, launch } of hops) {
      const { x, y } = fielded!.spot;
      expect(isWarningTrack(launch.angle, Math.hypot(x, y))).toBe(true);
    }
  });

  it("a first baseman who takes it to the bag alone never throws it away", () => {
    const throws = playMany({ defense: makeDefense({ fielding: 0 }) }, ["hard_grounder"], 6000)
      .filter((p) => p.error?.kind === "throw")
      .map((p) => p.fielded!);
    expect(throws.length).toBeGreaterThan(20);
    for (const { fielder, spot } of throws) {
      if (fielder.position === "1B") expect(distanceToBase(spot, 1)).toBeGreaterThan(8);
    }
  });

  it("ground-rule double: everyone gets exactly two bases", () => {
    const play = find({ runners: bases(1) }, ["line_drive", "deep_fly"], (p) => p.groundRule);
    expect(play.hit).toBe(Hit.Double);
    expect(play.moves.map((m) => m.to)).toEqual([3, 2]);
    expect(play.rbi).toBe(0);
  });

  it("no RBI on a double play", () => {
    const play = find(
      { runners: bases(1, 3) },
      ["hard_grounder", "weak_grounder"],
      (p) => p.outcome === "double_play" && p.moves[0].to === 4,
    );
    expect(play.rbi).toBe(0);
  });

  it("no sacrifice fly with two outs", () => {
    expect(count(playMany({ runners: bases(3), outs: 2 }, ["deep_fly"]), (p) => p.isSacFly)).toBe(
      0,
    );
  });

  it("a runner who only scores because of a wild throw is unearned and drives in nobody", () => {
    const play = find(
      { runners: bases(2), outs: 2 },
      ["weak_grounder", "hard_grounder"],
      (p) => p.error?.kind === "throw" && p.moves[0].to === 4,
    );
    expect(play).toMatchObject({ outcome: "reached_on_error", hit: null, rbi: 0, outsLost: 1 });
    expect(play.unearnedFrom).toEqual([2]);
  });

  it("no two runners ever end up on one base, or pass each other", () => {
    const layouts = [bases(1), bases(2), bases(3), bases(1, 2), bases(1, 3), bases(2, 3)];
    for (const runners of [...layouts, bases(1, 2, 3)]) {
      for (const outs of [0, 1, 2]) {
        for (const play of playMany({ runners, outs }, CONTACTS, 200)) {
          expect(outs + play.outsRecorded).toBeLessThanOrEqual(3);
          // Nobody's base matters once the side is out.
          if (outs + play.outsRecorded === 3) continue;
          const safe = play.moves.flatMap((m) => (m.to === "out" ? [] : [m.to]));
          // Lead runner first, so bases go down, except that several can score.
          safe.forEach((to, i) => {
            if (i > 0) expect(to < safe[i - 1] || safe[i - 1] === 4).toBe(true);
          });
          for (const move of play.moves) {
            if (move.to !== "out") expect(move.to).toBeGreaterThanOrEqual(Math.max(1, move.from));
          }
        }
      }
    }
  });
});

describe("the call", () => {
  const nameOf = (id: string) => `Name-${id}`;

  it("is short enough to say, for every kind of play", () => {
    const outcomes = new Set<string>();
    for (const outs of [0, 1, 2]) {
      const runners = [
        { id: "r1", from: 1 as const, sprint: 27 },
        { id: "r2", from: 2 as const, sprint: 27 },
      ];
      for (const play of playMany({ outs, runners }, CONTACTS, 1500)) {
        outcomes.add(play.outcome);
        const lines = describePlay(play, nameOf);
        expect(lines.length).toBeLessThanOrEqual(2);
        if (play.error) expect(lines.length).toBe(2);
        for (const line of lines) {
          expect(line).not.toMatch(/undefined|NaN/);
          expect(line.split(" ").length).toBeLessThanOrEqual(14);
        }
      }
    }
    expect(outcomes.size).toBe(7);
  });

  it("mentions a runner who takes an extra base", () => {
    const from = (base: 1 | 2 | 3) => ({ runners: [{ id: "r", from: base, sprint: 29 }] });
    const sayFor = (overrides: Partial<BallInPlayInput>, wanted: (p: PlayResult) => boolean) =>
      describePlay(playMany(overrides).find(wanted)!, nameOf)[1];
    const took = (play: PlayResult, outcome: string, to: number) =>
      play.outcome === outcome && !play.error && play.moves[0].to === to;
    expect(sayFor(from(1), (p) => took(p, "hit", 3) && p.hit === Hit.Single)).toMatch(
      /first to third/,
    );
    expect(sayFor(from(2), (p) => took(p, "fly_out", 3))).toMatch(/tags and takes third/);
    expect(sayFor(from(3), (p) => took(p, "fly_out", 4))).toBe("Sacrifice fly.");
    const both = { runners: [...from(3).runners, { id: "r2", from: 2 as const, sprint: 29 }] };
    expect(sayFor(both, (p) => took(p, "fly_out", 4) && p.moves[1].to === 3)).toMatch(
      /other runner takes third/,
    );
  });

  it("says that a ball got past whoever dived for it", () => {
    const missed = playMany({}, CONTACTS, 1500).find(
      (p) => p.fielded?.missedDive && p.hit === Hit.Double && !p.groundRule,
    )!;
    const [call] = describePlay(missed, nameOf);
    expect(call).toContain(
      `${nameOf(missed.fielded!.missedDive!.playerId)} dives, but it gets past him.`,
    );
    expect(call).not.toMatch(/misses/);
  });

  it("calls a ball what a fan would", () => {
    const plays = playMany({}, CONTACTS, 6000);
    const say = (wanted: (p: PlayResult) => boolean) =>
      plays.filter(wanted).map((p) => describePlay(p, nameOf).join(" "));
    const infield = (p: PlayResult) => !p.fielded?.fielder.position.endsWith("F");
    const groundOuts = say((p) => p.outcome === "ground_out");
    expect(groundOuts.length).toBeGreaterThan(100);
    expect(groundOuts.filter((line) => /line drive/i.test(line))).toEqual([]);
    const bloops = say((p) => p.outcome === "hit" && infield(p) && p.launch.launchAngle >= 24);
    expect(bloops.length).toBeGreaterThan(0);
    expect(bloops.filter((line) => /infield single/i.test(line))).toEqual([]);
    const alone = say((p) => p.outcome === "hit" && p.error !== null);
    expect(alone.length).toBeGreaterThan(0);
    expect(alone.filter((line) => /everyone/.test(line))).toEqual([]);
  });

  it("names the base where the lead runner is out", () => {
    const runners = [{ id: "r", from: 1 as const, sprint: 27 }];
    const play = playMany({ runners }).find((p) => p.outcome === "fielders_choice")!;
    expect(describePlay(play, nameOf)[0]).toMatch(/gets the runner at second/);
  });

  it("uses the position when nobody knows the fielder's name", () => {
    const play = playMany({}, ["medium_fly"]).find((p) => p.outcome === "fly_out")!;
    expect(describePlay(play, () => undefined)[0]).toMatch(
      /the \w+( \w+)? ?(fielder|baseman)|fly/i,
    );
  });
});

describe("weather", () => {
  it("comes from the seed and stays in range", () => {
    expect(weatherForSeed(12)).toEqual(weatherForSeed(12));
    expect(weatherForSeed(null)).toEqual(NEUTRAL_WEATHER);
    for (let seed = 0; seed < 1000; seed++) {
      const { temperatureF, windMph, windTowardDeg } = weatherForSeed(seed);
      expect(temperatureF).toBeGreaterThanOrEqual(45);
      expect(temperatureF).toBeLessThanOrEqual(98);
      expect(windMph).toBeLessThanOrEqual(20);
      expect(windMph).toBeGreaterThanOrEqual(0);
      expect(windTowardDeg).toBeLessThan(360);
    }
  });

  it.each([
    [
      { temperatureF: 82, windMph: 9, windTowardDeg: 320 },
      "Warm, 82 degrees, wind blowing out to left.",
    ],
    [
      { temperatureF: 50, windMph: 15, windTowardDeg: 180 },
      "Cold, 50 degrees, strong wind blowing in.",
    ],
    [
      { temperatureF: 70, windMph: 8, windTowardDeg: 90 },
      "Mild, 70 degrees, wind blowing across to right.",
    ],
    [{ temperatureF: 60, windMph: 2, windTowardDeg: 0 }, "Cool, 60 degrees, no wind to speak of."],
    [
      { temperatureF: 93, windMph: 8, windTowardDeg: 270 },
      "Hot, 93 degrees, wind blowing across to left.",
    ],
  ])("%o reads %s", (weather, words) => {
    expect(describeWeather(weather)).toBe(words);
  });
});

describe("reading the game", () => {
  it("copes with an old save that has almost nothing in it", () => {
    const state = makeState({
      baseLayout: [1, 0, 0],
      baseRunnerIds: undefined,
      lineupPositions: undefined,
      weather: undefined,
      rosterPitchers: undefined,
    });
    const input = buildPlayInput(state, {
      contact: "line_drive",
      strategy: "balanced",
      playSeed: 1,
    });
    expect(input.defense).toHaveLength(9);
    expect(input.weather).toEqual(NEUTRAL_WEATHER);
    expect(input.runners).toEqual([{ id: null, from: 1, sprint: expect.any(Number) }]);
    expect(resolveBallInPlay(input).moves).toHaveLength(2);
  });

  it("puts the fielding team's lineup in the field with their own ratings", () => {
    const ids = LINEUP_POSITIONS.map((p) => `home-${p}`);
    const state = makeState({
      atBat: 0,
      lineupOrder: [[], ids],
      lineupPositions: [[], LINEUP_POSITIONS],
      rosterPitchers: [[], ["ace"]],
      playerOverrides: [
        {},
        {
          "home-SS": { fielding: 90 },
          "home-3B": { fielding: 30 },
          "home-LF": { fielding: 60, position: "C" },
          "home-RF": { fielding: 60 },
        },
      ],
    });
    const { defense } = buildPlayInput(state, {
      contact: "line_drive",
      strategy: "balanced",
      playSeed: 1,
    });
    const at = (position: string) => defense.find((f) => f.position === position)!;
    expect(at("P").playerId).toBe("ace");
    expect(at("SS").playerId).toBe("home-SS");
    expect(at("SS").glove).toBeGreaterThan(at("3B").glove);
    // The left fielder is a catcher by trade.
    expect(at("LF").glove).toBeLessThan(at("RF").glove);
    expect(distanceToBase(at("1B").spot, 1)).toBeLessThan(30);
  });
});

describe("golden plays", () => {
  /** If this changes, the same seed plays a different game: bump `RULES_VERSION`. */
  it("a seed keeps giving the same plays", () => {
    const summary = CONTACTS.map((contact, i) => {
      const play = resolveBallInPlay(makeInput({ contact, playSeed: 1000 + i }));
      const { launch, flight, fielded } = play;
      const where = `${launch.angle.toFixed(3)}° ${flight.distance.toFixed(2)} ft`;
      return `${contact}: ${play.outcome}, ${where}, ${fielded?.fielder.position ?? "gone"}`;
    });
    expect(summary).toMatchInlineSnapshot(`
      [
        "pop_up: fly_out, 28.657° 56.82 ft, 1B",
        "weak_grounder: reached_on_error, -13.695° 21.46 ft, SS",
        "hard_grounder: hit, -27.946° 26.85 ft, LF",
        "line_drive: hit, -21.145° 212.44 ft, LF",
        "medium_fly: home_run, 42.590° 337.67 ft, gone",
        "deep_fly: fly_out, 2.242° 399.84 ft, CF",
      ]
    `);
  });
});
