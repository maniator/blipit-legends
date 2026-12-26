import type { PlateSpot, Umpire } from "../contract";
import { hypot } from "../math";
import type { Dice } from "../random";

export const isStrike = (spot: PlateSpot): boolean =>
  Math.abs(spot.x) <= 1 && Math.abs(spot.y) <= 1;

/** How far a pitch is outside the zone, or inside it when negative. */
export const outsideBy = (spot: PlateSpot): number => {
  const x = Math.abs(spot.x) - 1;
  const y = Math.abs(spot.y) - 1;
  return x > 0 && y > 0 ? hypot(x, y) : Math.max(x, y);
};

/** Wrong calls in every 1,000 pitches taken, when nobody says who the umpire is. */
const AVERAGE_MISSES = 70;
/**
 * How far off an umpire's eye is for each wrong call in 1,000, and how far their zone's edge lies
 * outside the real one. Both grow with the miss rate, so a wide or tight zone changes which calls
 * are missed and not how many. Measured on the pitches that batters take.
 */
const EYE: Record<Umpire["zone"], { blur: number; edge: number }> = {
  tight: { blur: 0.0019, edge: -0.00095 },
  average: { blur: 0.0021, edge: 0 },
  wide: { blur: 0.0018, edge: 0.0009 },
};

/** Can this umpire call a game? Setups and saves come from outside. */
export const isUmpire = (umpire: Umpire): boolean =>
  Number.isFinite(umpire?.missRate) &&
  umpire.missRate >= 0 &&
  Object.keys(EYE).includes(umpire.zone);

/** The umpire calls what they see, and near the edges that can be wrong. */
export const umpireSeesStrike = (
  spot: PlateSpot,
  umpire: Pick<Umpire, "missRate" | "zone"> | undefined,
  dice: Dice,
): boolean => {
  const { missRate, zone } = umpire ?? { missRate: AVERAGE_MISSES, zone: "average" };
  const { blur, edge } = EYE[zone];
  return outsideBy(spot) + dice.normal("umpire") * blur * missRate <= edge * missRate;
};
