import type { OldPitchType } from "@feat/gameplay/constants/pitchTypes";
import { getRngState, peekSeed, reinitSeed } from "@shared/utils/rng";
import { describe, expect, it } from "vitest";

import type { LocatePitchOptions } from "./locatePitch";
import { locatePitch, MAX_CHASE, MAX_MISS, MAX_MISS_INSIDE, MIN_MISS } from "./locatePitch";
import { createPitchStream } from "./pitchStream";
import type { PitchLocation } from "./types";

const SAMPLES = 4000;
const TYPES: OldPitchType[] = ["fastball", "slider", "curveball", "changeup"];

const throwMany = (options: LocatePitchOptions, count = SAMPLES): PitchLocation[] =>
  Array.from({ length: count }, (_, i) => locatePitch(createPitchStream(7, i), options));

const inZone = ({ x, y }: PitchLocation): boolean => Math.abs(x) <= 1 && Math.abs(y) <= 1;
const share = (pitches: PitchLocation[], test: (p: PitchLocation) => boolean): number =>
  pitches.filter(test).length / pitches.length;
const mean = (pitches: PitchLocation[], axis: "x" | "y"): number =>
  pitches.reduce((sum, p) => sum + p[axis], 0) / pitches.length;
const spread = (pitches: PitchLocation[], axis: "x" | "y"): number => {
  const middle = mean(pitches, axis);
  return Math.sqrt(pitches.reduce((sum, p) => sum + (p[axis] - middle) ** 2, 0) / pitches.length);
};

const situations = TYPES.flatMap((pitchType) =>
  (["R", "L"] as const).flatMap((batterSide) =>
    (["R", "L"] as const).flatMap((pitcherHand) =>
      [
        { balls: 0, strikes: 0, controlMod: 0, fatigueFactor: 1 },
        { balls: 0, strikes: 2, controlMod: -20, fatigueFactor: 1.6 },
        { balls: 3, strikes: 0, controlMod: 20, fatigueFactor: 1 },
      ].map((rest) => ({ pitchType, batterSide, pitcherHand, ...rest })),
    ),
  ),
);

describe("locatePitch", () => {
  it("always agrees with the call", () => {
    for (const situation of situations) {
      expect(share(throwMany({ ...situation, outcome: "called_strike" }, 500), inZone)).toBe(1);
      const balls = throwMany({ ...situation, outcome: "ball" }, 500);
      const clear = (p: PitchLocation) => Math.max(Math.abs(p.x), Math.abs(p.y)) >= MIN_MISS;
      expect(share(balls, clear)).toBe(1);
    }
  });

  it("keeps every pitch reachable, and never through the batter", () => {
    for (const situation of situations) {
      const inside = situation.batterSide === "R" ? -1 : 1;
      const farthest = (outcome: LocatePitchOptions["outcome"], by: (p: PitchLocation) => number) =>
        Math.max(...throwMany({ ...situation, outcome }, 500).map(by));
      const fromMiddle = ({ x, y }: PitchLocation) => Math.max(Math.abs(x), Math.abs(y));
      expect(farthest("ball", fromMiddle)).toBeLessThanOrEqual(MAX_MISS);
      expect(farthest("ball", ({ x }) => x * inside)).toBeLessThanOrEqual(MAX_MISS_INSIDE);
      expect(farthest("swinging_strike", fromMiddle)).toBeLessThanOrEqual(MAX_CHASE);
    }
  });

  it("gives batters a believable mix of strikes and chases", () => {
    const zoneShare = (options: LocatePitchOptions) => share(throwMany(options), inZone);
    expect(zoneShare({ outcome: "swinging_strike", pitchType: "fastball" })).toBeCloseTo(0.6, 1);
    expect(zoneShare({ outcome: "swinging_strike", pitchType: "slider" })).toBeCloseTo(0.38, 1);
    expect(zoneShare({ outcome: "foul", pitchType: "fastball" })).toBeCloseTo(0.72, 1);
    expect(zoneShare({ outcome: "in_play", battedBallType: "line_drive" })).toBeCloseTo(0.9, 1);
    expect(zoneShare({ outcome: "in_play", battedBallType: "pop_up" })).toBeCloseTo(0.65, 1);
    expect(zoneShare({ outcome: "in_play", bunt: true })).toBeCloseTo(0.8, 1);
    expect(zoneShare({ outcome: "in_play" })).toBeCloseTo(0.8, 1);
  });

  it("expands the zone when the pitcher is well ahead", () => {
    const swing = { outcome: "swinging_strike", pitchType: "slider" } as const;
    expect(share(throwMany({ ...swing, balls: 0, strikes: 2 }), inZone)).toBeLessThan(
      share(throwMany(swing), inZone) - 0.05,
    );
    const ball = { outcome: "ball", pitchType: "slider" } as const;
    expect(spread(throwMany({ ...ball, strikes: 2 }), "y")).toBeGreaterThan(
      spread(throwMany(ball), "y"),
    );
  });

  it("breaks sliders away from the pitcher's arm, mirrored for left-handers", () => {
    const slider = { outcome: "called_strike", pitchType: "slider" } as const;
    const righty = mean(throwMany({ ...slider, pitcherHand: "R", batterSide: "R" }), "x");
    const lefty = mean(throwMany({ ...slider, pitcherHand: "L", batterSide: "L" }), "x");
    expect(righty).toBeGreaterThan(0.15);
    expect(lefty).toBeCloseTo(-righty, 1);
  });

  it("misses high with fastballs and low with everything else", () => {
    const missHigh = (pitchType: OldPitchType) =>
      share(throwMany({ outcome: "ball", pitchType }), (p) => p.y > 1);
    expect(missHigh("fastball")).toBeGreaterThan(0.25);
    for (const pitchType of TYPES.slice(1)) expect(missHigh(pitchType)).toBeLessThan(0.12);
  });

  it("puts grounders low and pop-ups high", () => {
    const height = (battedBallType: LocatePitchOptions["battedBallType"]) =>
      mean(throwMany({ outcome: "in_play", pitchType: "fastball", battedBallType }), "y");
    expect(height("weak_grounder")).toBeLessThan(height("line_drive") - 0.2);
    expect(height("line_drive")).toBeLessThan(height("medium_fly"));
    expect(height("medium_fly")).toBeLessThan(height("pop_up"));
  });

  it("scatters more with poor control and tired arms, and hangs tired breaking balls", () => {
    const base = { outcome: "called_strike", pitchType: "curveball" } as const;
    const ball = { outcome: "ball", pitchType: "fastball" } as const;
    expect(spread(throwMany({ ...ball, controlMod: 20 }), "x")).toBeLessThan(
      spread(throwMany({ ...ball, controlMod: -20 }), "x"),
    );
    expect(mean(throwMany({ ...base, fatigueFactor: 1.6 }), "y")).toBeGreaterThan(
      mean(throwMany(base), "y"),
    );
  });

  it("comes back toward the middle on 3-0", () => {
    const slider = { outcome: "called_strike", pitchType: "slider" } as const;
    const pitches = (balls: number) => Math.abs(mean(throwMany({ ...slider, balls }), "y"));
    expect(pitches(3)).toBeLessThan(pitches(0));
  });

  it("never lines misses up along the edge of the box", () => {
    const missed = [
      ...situations.flatMap((s) => [
        { ...s, outcome: "ball" as const },
        { ...s, outcome: "swinging_strike" as const },
      ]),
      { outcome: "ball", pitchType: "fastball", balls: 3, controlMod: 20 },
      { outcome: "in_play", bunt: true, controlMod: 20 },
    ] satisfies LocatePitchOptions[];
    for (const options of missed) {
      const misses = throwMany(options, 2000).filter((p) => !inZone(p));
      const onEdge = ({ x, y }: PitchLocation) => Math.max(Math.abs(x), Math.abs(y)) === MIN_MISS;
      expect(share(misses, onEdge)).toBeLessThan(0.05);
    }
  });

  it("throws intentional balls far outside, away from the batter", () => {
    expect(locatePitch(createPitchStream(1, 1), { outcome: "intentional_walk" }).x).toBe(3);
    const lefty = { outcome: "intentional_walk", batterSide: "L" } as const;
    expect(locatePitch(createPitchStream(1, 1), lefty).x).toBe(-3);
  });

  it.each([0, 0.5, 0.999999])("still obeys the call when every draw is %d", (draw) => {
    for (const situation of situations) {
      const strike = locatePitch(() => draw, { ...situation, outcome: "called_strike" });
      expect(inZone(strike)).toBe(true);
      const ball = locatePitch(() => draw, { ...situation, outcome: "ball" });
      expect(Math.max(Math.abs(ball.x), Math.abs(ball.y))).toBeGreaterThanOrEqual(MIN_MISS);
    }
  });

  it("rounds to values that survive a save", () => {
    for (const pitch of throwMany({ outcome: "in_play", battedBallType: "line_drive" })) {
      expect(JSON.parse(JSON.stringify(pitch))).toEqual(pitch);
      expect(pitch.x).toBe(Number(pitch.x.toFixed(2)));
    }
  });
});

describe("createPitchStream", () => {
  it("repeats for the same seed and pitch, and differs otherwise", () => {
    const first = (seed: number, key: number) => createPitchStream(seed, key)();
    expect(first(1, 2)).toBe(first(1, 2));
    expect(first(1, 2)).not.toBe(first(1, 3));
    expect(first(1, 2)).not.toBe(first(2, 2));
  });

  it("leaves the game's own random sequence alone", () => {
    reinitSeed("abc");
    const position = getRngState();
    throwMany({ outcome: "ball" }, 50);
    expect(getRngState()).toBe(position);
    expect(peekSeed()).toBe(parseInt("abc", 36));
  });
});
