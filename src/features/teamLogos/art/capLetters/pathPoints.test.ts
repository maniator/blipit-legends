import { describe, expect, it } from "vitest";

import { bothSides, circle, fill, inside, outlined, place, reach, symmetric } from "./art";
import { boundsOf } from "./bounds";
import { pathPoints } from "./pathPoints";

describe("pathPoints", () => {
  it("follows absolute and relative lines, and numbers without a space between them", () => {
    expect(pathPoints("M1 2 4-5h3v2l-1-1Z")).toEqual([
      [1, 2],
      [4, -5],
      [7, -5],
      [7, -3],
      [6, -4],
    ]);
  });

  it("mirrors the last control point in a smooth curve", () => {
    const smooth = pathPoints("M0 0C0 10 10 10 10 0S20 -10 20 0");
    const written = pathPoints("M0 0C0 10 10 10 10 0C10 -10 20 -10 20 0");
    expect(smooth).toEqual(written);
  });
});

describe("boundsOf", () => {
  it("measures a circle through moves, turns, scales and mirrors", () => {
    const art = place({ x: 50, y: 40, scale: 2, turn: 90 }, bothSides(fill(circle(10, 0, 5), "")));
    const { left, top, right, bottom } = boundsOf(art);
    expect([left, top, right, bottom].map(Math.round)).toEqual([40, 10, 60, 70]);
  });

  it("ignores details inside a shape but not a reach point", () => {
    const square = outlined("M0 0H10V10H0Z", "");
    expect(boundsOf([square, inside("M0 0H10V10H0Z", fill("M-50 -50H50Z", ""))])).toEqual(
      boundsOf(square),
    );
    expect(boundsOf([square, reach(-2, 12)])).toMatchObject({ left: -2, bottom: 12 });
  });
});

describe("symmetric", () => {
  it("runs back up the left side as a mirror image", () => {
    expect(
      symmetric(-5, [
        [4, -5, 6, -2, 6, 0],
        [0, 8],
      ]),
    ).toBe("M0 -5C4 -5 6 -2 6 0L0 8L-6 0C-6 -2 -4 -5 0 -5Z");
  });
});
