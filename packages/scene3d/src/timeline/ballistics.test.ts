import { describe, expect, it } from "vitest";

import type { Vec3 } from "../field/geometry";
import {
  flightPosition,
  flightReaches,
  flightThrough,
  flightVelocity,
  lofted,
  thrown,
} from "./ballistics";

const from: Vec3 = [-0.6, 1.8, -16.8];
const at: Vec3 = [0.3, 0.5, -0.5];
const spin: Vec3 = [-2.2, -3, 0];
const pitch = flightThrough({ t0: 2, t1: 2.55, from, through: { t: 2.5, at }, spin });

describe("ballistics", () => {
  it("passes a flight through the point asked for", () => {
    flightPosition(pitch, 2.5).forEach((v, i) => expect(v).toBeCloseTo(at[i], 9));
  });

  it("knows when a flight comes down to a height", () => {
    const t = flightReaches(pitch, 0.5)!;
    expect(t).toBeCloseTo(2.5, 9);
    expect(flightReaches(pitch, pitch.to[1] - 0.01)).toBeNull();
  });

  it("ends every flight where and when it was told to", () => {
    for (const seg of [pitch, thrown(1, 2.2, from, at), lofted(0, 5, at, [40, 1.8, -95])]) {
      flightPosition(seg, seg.t0).forEach((v, i) => expect(v).toBeCloseTo(seg.from[i], 9));
      flightPosition(seg, seg.t1).forEach((v, i) => expect(v).toBeCloseTo(seg.to[i], 9));
    }
  });

  it("moves as fast as it says", () => {
    const [a, b] = [flightPosition(pitch, 2.2), flightPosition(pitch, 2.2002)];
    flightVelocity(pitch, 2.2001).forEach((v, i) =>
      expect((b[i] - a[i]) / 0.0002).toBeCloseTo(v, 4),
    );
  });

  it("slows a pitch down on its way as air does, by 7 to 10 in 100", () => {
    const speed = (t: number) => Math.hypot(...flightVelocity(pitch, t));
    const lost = 1 - speed(2.5) / speed(2);
    expect(lost).toBeGreaterThan(0.07);
    expect(lost).toBeLessThan(0.1);
  });

  it("holds a hard throw up more than a lob", () => {
    const rise = (seconds: number, metres: number) => {
      const seg = thrown(0, seconds, [0, 1.6, 0], [0, 1.6, metres]);
      return flightPosition(seg, seconds / 2)[1] - 1.6;
    };
    // Nothing but gravity would have it 1.23 metres up halfway.
    expect(rise(1, 34)).toBeLessThan(0.9);
    expect(rise(1, 10)).toBeGreaterThan(1.1);
  });
});
