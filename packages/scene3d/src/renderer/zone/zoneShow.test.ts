import { describe, expect, it } from "vitest";

import type { PlayScript } from "../../timeline/types";
import { thrownPitch } from "./thrownPitch";
import type { ZoneFrame } from "./zoneShow";
import { touchesZone, zoneShow } from "./zoneShow";

/** A pitch to a hitter of average height, called a second after it left the hand. */
const play = ({ x = 0, y = 0.9 }: { x?: number; y?: number } = {}): PlayScript =>
  ({
    event: { seq: 1, battingTeam: 0, kind: "pitch" },
    duration: 6,
    revealAt: 3,
    actors: [{ role: "batter", physique: { height: 1 } }],
    ball: [
      { t0: 0, t1: 2, kind: "held", by: "pitcher", hand: "throwing" },
      { t0: 2, t1: 2.5, kind: "flight", from: [0.5, 1.8, -17], to: [x, y, 0], accel: [0, 0, 0] },
    ],
    shots: [{ t: 0, kind: "center_field", subject: null }],
  }) as unknown as PlayScript;

const script = play();
const pitch = thrownPitch(script)!;
const tv = { mode: "auto", calm: false } as const;
const call = { about: "call", truth: "strike" } as const;
const live = (time: number, more: Partial<ZoneFrame> = {}): ZoneFrame => ({
  script,
  time,
  replaying: false,
  look: call,
  ...more,
});
const replay = (time: number, more: Partial<ZoneFrame> = {}) =>
  live(time, { replaying: true, zone: true, elapsed: time - 1, until: pitch.cross, ...more });

it("finds when a pitch gets to the zone, and whether it touched it", () => {
  expect(pitch.release).toBe(2);
  expect(pitch.cross).toBeGreaterThan(2.4);
  expect(pitch.cross).toBeLessThan(2.5);
  expect(touchesZone(pitch)).toBe(true);
  expect(touchesZone(thrownPitch(play({ x: 0.6 }))!)).toBe(false);
  expect(touchesZone(thrownPitch(play({ y: 0.1 }))!)).toBe(false);
  expect(thrownPitch({ ...play(), ball: [] })).toBeNull();
});

describe("over the live picture", () => {
  it("comes after the call, for close calls that are not shown again", () => {
    expect(zoneShow(live(2.9), tv)).toBeNull();
    expect(zoneShow(live(4), tv)).toMatchObject({ opacity: 1, head: pitch.cross });
    expect(zoneShow(live(4, { shownAgain: true }), tv)).toBeNull();
    expect(zoneShow(live(4, { look: null }), tv)).toBeNull();
    expect(zoneShow(live(4, { look: { about: "chase", truth: "ball" } }), tv)).toBeNull();
  });

  it("belongs to the directed cameras, and is never only a flash", () => {
    expect(zoneShow(live(4), { mode: null, calm: false })).toBeNull();
    expect(zoneShow(live(4, { rate: 5 }), tv)).toBeNull();
  });
});

describe("in a replay", () => {
  it("draws the way of the ball, and says what it was only once it is there", () => {
    expect(zoneShow(replay(1.9), tv)).toMatchObject({ head: null, verdict: null });
    expect(zoneShow(replay(2.2), tv)).toMatchObject({ head: 2.2, verdict: null });
    expect(zoneShow(replay(pitch.cross), tv)).toMatchObject({ verdict: "strike" });
  });

  it("goes by what was recorded, or else by the picture", () => {
    const recorded = { look: { about: "call", truth: "ball" } } as const;
    expect(zoneShow(replay(pitch.cross, recorded), tv)!.verdict).toBe("ball");
    expect(zoneShow(replay(pitch.cross, { look: null }), tv)!.verdict).toBe("strike");
  });

  it("stands still for viewers who asked for less motion", () => {
    const calm = { mode: "auto", calm: true } as const;
    expect(zoneShow(replay(1.001), calm)!.opacity).toBe(1);
    expect(zoneShow(replay(2.2), calm)!.head).toBeNull();
  });
});
