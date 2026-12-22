import type { PlayScript } from "@feat/broadcast/timeline/types";
import { expect, it } from "vitest";

import { Blink } from "./blink";

const play = (skips?: boolean) => ({ skips }) as PlayScript;

it("shuts the eyes at the first moment of a play that skips ahead, and only then", () => {
  const blink = new Blink();
  const [usual, ahead] = [play(), play(true)];
  expect(blink.light(usual, 10)).toBe(1);
  expect(blink.light(ahead, 20)).toBe(0);
  expect(blink.light(ahead, 20.25)).toBeGreaterThan(0);
  expect(blink.light(ahead, 20.25)).toBeLessThan(1);
  expect(blink.light(ahead, 20.5)).toBe(1);
  expect(blink.light(usual, 20.6)).toBe(1);
});
