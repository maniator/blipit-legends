import { expect, it } from "vitest";

import { nearPlaneOf } from "./nearPlane";

/** Metres between two depths that the 24 bits kept for each point can tell apart, that far away. */
const smallestStep = (metres: number, near: number): number => metres ** 2 / (near * 2 ** 24);

/** Gumlark, 2026-12-22, saw black specks of hair all over a helmet. */
it.each([10, 40, 80, 150])("tells hair from the helmet over it from %d metres away", (metres) => {
  const near = nearPlaneOf({ seated: false, free: false, metres });
  // A slanted surface needs several steps between the two, which are 3 mm apart.
  expect(smallestStep(metres, near)).toBeLessThan(0.003 / 5);
  // A player who leaves the field may walk past the camera.
  expect(near).toBeLessThanOrEqual(2.5);
  expect(near).toBeLessThan(metres / 10);
});

it("cuts nothing off for whoever flies the camera or sits in the stands", () => {
  expect(nearPlaneOf({ seated: false, free: true, metres: 100 })).toBeLessThanOrEqual(0.3);
  expect(nearPlaneOf({ seated: true, free: false, metres: 100 })).toBeLessThan(1);
  expect(nearPlaneOf({ seated: false, free: false, metres: 1 })).toBeLessThanOrEqual(0.3);
});

it("shows the hands and the bill of the cap of whoever the viewer looks out of", () => {
  const eyes = { inside: true, seated: false, free: false, metres: 100 };
  expect(nearPlaneOf(eyes)).toBeLessThan(0.2);
});
