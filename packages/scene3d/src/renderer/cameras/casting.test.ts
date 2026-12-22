import { expect, it } from "vitest";

import { walledShare } from "./casting";

it("knows that a dugout hides whoever walks in beside it from the camera at its far end", () => {
  const look = (x: number, z: number) => [{ at: [x, z] as const }];
  expect(walledShare("low_first", look(15, 5))).toBe(1);
  expect(walledShare("low_third", look(-15, 5))).toBe(1);
  expect(walledShare("low_third", look(15, 5))).toBe(0);
  expect(walledShare("high_home", look(15, 5))).toBe(0);
  expect(walledShare("low_first", look(0, 0))).toBe(0);
});
