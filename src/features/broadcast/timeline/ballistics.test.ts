import type { Vec3 } from "@feat/broadcast/field/geometry";
import { describe, expect, it } from "vitest";

import { flight, flightPosition, flightReaches, flightThrough } from "./ballistics";

const from: Vec3 = [-0.6, 1.8, -16.8];
const at: Vec3 = [0.3, 0.5, -0.5];
const spin: Vec3 = [-2.2, -3, 0];
const to = flightThrough({ t0: 2, t1: 2.55, from, through: { t: 2.5, at }, spin });
const pitch = flight(2, 2.55, from, to, spin);

describe("ballistics", () => {
  it("passes a flight through the point asked for", () => {
    flightPosition(pitch, 2.5).forEach((v, i) => expect(v).toBeCloseTo(at[i], 9));
  });

  it("knows when a flight comes down to a height", () => {
    const t = flightReaches(pitch, 0.5)!;
    expect(t).toBeCloseTo(2.5, 9);
    expect(flightReaches(pitch, to[1] - 0.01)).toBeNull();
  });
});
