import { between, choose, pick, seedOf } from "../renderer/ballpark/variety";
import { clamp, smooth } from "./ease";

/**
 * The derby as numbers. Distances are in "lengths": a runner can be one length ahead of or behind
 * the middle of the pack, and the pack covers PACE of them a second.
 */
export const PACE = 4.5;
export const RUNNERS = 4;

type Offsets = readonly number[];

export interface Race {
  /** Seconds from the start to the winner reaching the line. */
  length: number;
  winner: number;
  /** Which runner has each lane, far rail first. Says nothing about the result. */
  lanes: readonly number[];
  /** Everyone's place around the pack at evenly spaced moments. */
  marks: readonly Offsets[];
}

export const winnerOf = (seed: string): number => Math.floor(pick(seedOf(seed), 0, 31) * RUNNERS);

const shuffled = (seed: number, channel: number): number[] =>
  Array.from({ length: RUNNERS }, (_, i) => i).sort(
    (a, b) => pick(seed, a, channel) - pick(seed, b, channel),
  );

/** Offsets for a finishing or passing order, leader first, `gap` apart with some give. */
const spread = (order: readonly number[], first: number, gap: number, seed: number): Offsets => {
  const offsets: number[] = [];
  order.reduce((place, runner) => {
    offsets[runner] = place;
    return place - gap * between(0.6, 1.3, pick(seed, runner, 7));
  }, first);
  return offsets;
};

const led = (order: readonly number[], leader: number): number[] => [
  leader,
  ...order.filter((runner) => runner !== leader),
];

export const planRace = (seedText: string, length: number): Race => {
  const seed = seedOf(seedText);
  const winner = winnerOf(seedText);
  const count = Math.max(2, Math.round(length / 1.5));
  const marks: Offsets[] = [Array.from({ length: RUNNERS }, () => 0)];
  // Short legs between marks leave no room for the biggest moves without someone going backward.
  const gap = Math.min(0.68, (length / count) * 0.5);
  let leader = -1;
  for (let i = 1; i < count; i++) {
    const fresh = shuffled(seed, 40 + i).filter((runner) => runner !== leader);
    // Usually someone else leads into the stretch, so the finish has a pass in it.
    const late = i === count - 1 && pick(seed, i, 33) < 0.75;
    leader = choose(late ? fresh.filter((r) => r !== winner) : fresh, pick(seed, i, 34));
    marks.push(spread(led(shuffled(seed, 80 + i), leader), 0.95, gap, seed + i));
  }
  marks.push(spread(led(shuffled(seed, 35), winner), 0.5, 0.33, seed));
  return { length, winner, lanes: shuffled(seed, 32), marks };
};

/** How far the pack has run. It gathers speed off the line, and eases up past the finish. */
export const packAt = (race: Race, time: number): number => {
  const running = clamp(time, 0, race.length);
  const after = Math.max(0, time - race.length);
  return (
    PACE * (running - 0.2 * (1 - Math.exp(-running / 0.2)) + 1.6 * (1 - Math.exp(-after / 1.6)))
  );
};

export const offsetsAt = (race: Race, time: number): Offsets => {
  const last = race.marks.length - 1;
  const at = clamp(time / race.length) * last;
  const from = Math.min(last - 1, Math.floor(at));
  const amount = smooth(at - from);
  const [before, after] = [race.marks[from] as Offsets, race.marks[from + 1] as Offsets];
  return before.map((offset, i) => between(offset, after[i] as number, amount));
};

/** Where each runner's nose is, in lengths from the start. */
export const positionsAt = (race: Race, time: number): number[] => {
  const pack = packAt(race, time);
  return offsetsAt(race, time).map((offset) => pack + offset);
};

/** The line stands exactly where the winner's nose is when the race ends. */
export const finishLine = (race: Race): number =>
  positionsAt(race, race.length)[race.winner] as number;

export const leaderAt = (race: Race, time: number): number => {
  const positions = positionsAt(race, time);
  return positions.indexOf(Math.max(...positions));
};
