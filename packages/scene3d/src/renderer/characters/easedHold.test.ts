import { expect, it } from "vitest";

import { EasedHold } from "./easedHold";

const FRAME = 1 / 60;
const HELD = { lean: 10, share: 1, open: 1 };

it("closes and lets go within a moment, not in one picture", () => {
  const hold = new EasedHold();
  hold.toward(null, { time: 1, pace: 0 });
  expect(hold.toward(HELD, { time: 1 + FRAME, pace: 0 }).share).toBeLessThan(0.2);
  for (let n = 2; n < 12; n++) hold.toward(HELD, { time: 1 + n * FRAME, pace: 0 });
  expect(hold.share).toBe(1);
  expect(hold.toward(null, { time: 1 + 12 * FRAME, pace: 0 }).share).toBeGreaterThan(0.8);
});

it("has the bat firmly at once when a replay or a pause steps back", () => {
  const hold = new EasedHold();
  hold.toward(null, { time: 12, pace: 0 });
  expect(hold.toward(HELD, { time: 9, pace: 0 }).share).toBe(1);
  expect(hold.toward(null, { time: 8, pace: 0 }).share).toBe(0);
});

it("does not jump when the next play starts its own clock", () => {
  const hold = new EasedHold();
  hold.toward(null, { time: 12, pace: 0 });
  expect(hold.toward(HELD, { time: 0, pace: 0, opens: true }).share).toBeLessThan(0.3);
});

it("opens for a handle it has not reached yet", () => {
  const hold = new EasedHold();
  hold.toward(null, { time: 1, pace: 0 });
  const near = { lean: 0, share: 0, open: 1 };
  for (let n = 1; n < 14; n++) hold.toward(near, { time: 1 + n * FRAME, pace: 0 });
  expect(hold.open).toBe(1);
  expect(hold.share).toBe(0);
});
