import type { FieldSpot, GroundSpot, Hand } from "../contract";
import { READY } from "./field";

type Spots = Partial<Record<FieldSpot, GroundSpot>>;

/** Nearer to second base, giving up range to turn two. */
const FOR_TWO: Spots = { "2B": [9, -40], SS: [-9.4, -40.2] };
/** On the grass, to cut off a run at the plate. */
const IN: Spots = { "1B": [16, -20], "2B": [7, -28.5], SS: [-7.5, -28.5], "3B": [-16, -20] };
/** The corners come in for a likely bunt. */
const FOR_BUNT: Spots = { "1B": [14, -20], "3B": [-13.5, -18.5] };
/** Beside the bag, to keep a runner close. */
const HOLDING: GroundSpot = [17.7, -21.9];
/** Three infielders on the pull side. The first baseman has to stay near the bag. */
const SHIFT: Record<Hand, Spots> = {
  L: { "1B": [18.3, -28], "2B": [14.3, -44.5], SS: [3, -43.3], "3B": [-9.1, -37.2] },
  R: { "1B": [14, -29.3], "2B": [-2.4, -43.3], SS: [-13.1, -42], "3B": [-19.8, -27.4] },
};

export interface Alignment {
  bats: Hand;
  power: number;
  shift: boolean;
  outs: number;
  onFirst: boolean;
  onSecond: boolean;
  onThird: boolean;
  /** A run now would tie the game or put the batting team ahead, late. */
  runMatters: boolean;
  bunt: boolean;
}

/** Where a fielder stands as the ball is hit. */
export const readySpot = (spot: FieldSpot, by: Alignment): GroundSpot => {
  const [x, z] = READY[spot];
  if (spot === "LF" || spot === "CF" || spot === "RF") {
    // Deeper for a slugger, shallower for a slap hitter.
    const deeper = 1 + by.power * 0.0015;
    return [x * deeper, z * deeper];
  }
  const two = by.outs < 2 && by.onFirst;
  if (by.outs < 2 && by.onThird && by.runMatters) return IN[spot] ?? [x, z];
  if (by.bunt && by.outs < 2) return FOR_BUNT[spot] ?? [x, z];
  if (spot === "1B" && by.onFirst && !by.onSecond) return HOLDING;
  if (by.shift) return SHIFT[by.bats][spot] ?? [x, z];
  return (two && FOR_TWO[spot]) || [x, z];
};
