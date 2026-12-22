import { between, choose, pick, seedOf } from "../renderer/ballpark/variety";
import { clamp, smooth } from "./ease";

/** The ball game as numbers: three caps in slots 0 to 2, and the swaps between them. */
export const CAPS = 3;

const PAIRS = [
  [0, 1],
  [1, 2],
  [0, 2],
] as const;

export interface Swap {
  slots: readonly [number, number];
  /** Whether the cap leaving the left slot passes in front. */
  leftInFront: boolean;
}

export interface Shuffle {
  /** The cap with the ball. Caps are numbered by the slot they start in. */
  ball: number;
  swaps: readonly Swap[];
}

export interface CapSpot {
  /** Which slot, with fractions on the way to another. */
  slot: number;
  /** 1 when passing nearest the crowd, -1 when passing behind. */
  near: number;
}

/** As many swaps as an eye can follow in the time. */
export const planShuffle = (seedText: string, seconds: number): Shuffle => {
  const seed = seedOf(seedText);
  const count = clamp(Math.floor(seconds / 0.8), 2, 18);
  const swaps: Swap[] = [];
  let last = -1;
  for (let i = 0; i < count; i++) {
    const options = [0, 1, 2].filter((pair) => pair !== last);
    last = choose(options, pick(seed, i, 51));
    swaps.push({
      slots: PAIRS[last] as readonly [number, number],
      leftInFront: pick(seed, i, 52) < 0.5,
    });
  }
  return { ball: Math.floor(pick(seed, 0, 50) * CAPS), swaps };
};

/** Where every cap is, in cap order. `amount` runs from 0 to 1 over the whole shuffle. */
export const capsAt = ({ swaps }: Shuffle, amount: number): CapSpot[] => {
  // The hands speed up as they go.
  const at = clamp(amount) * between(0.75, 1, clamp(amount)) * swaps.length;
  const spots: CapSpot[] = Array.from({ length: CAPS }, (_, slot) => ({ slot, near: 0 }));
  swaps.forEach(({ slots: [left, right], leftInFront }, i) => {
    const done = clamp(at - i);
    if (done <= 0) return;
    const fromLeft = spots.findIndex((spot) => spot.slot === left);
    const fromRight = spots.findIndex((spot) => spot.slot === right);
    const near = done < 1 ? Math.sin(done * Math.PI) * (leftInFront ? 1 : -1) : 0;
    const moved = done < 1 ? smooth(done) : 1;
    spots[fromLeft] = { slot: left + (right - left) * moved, near };
    spots[fromRight] = { slot: right + (left - right) * moved, near: -near };
  });
  return spots;
};

/** The slot the ball ends in, by following its cap through every swap. */
export const finalSlot = ({ ball, swaps }: Shuffle): number =>
  swaps.reduce(
    (slot, { slots: [left, right] }) => (slot === left ? right : slot === right ? left : slot),
    ball,
  );
