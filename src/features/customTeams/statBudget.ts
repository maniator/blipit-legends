/** Points a hitter with an average glove has for contact, power and speed. */
export const HITTER_BAT_BUDGET = 150;
/** Maximum `hitterStatTotal`: the bat budget plus an average glove at half price. */
export const HITTER_STAT_CAP = 180;
/** Maximum allowed sum of velocity + control + movement for a pitcher. */
export const PITCHER_STAT_CAP = 160;

export interface HitterStats {
  contact: number;
  power: number;
  speed: number;
  fielding: number;
}

/**
 * A hitter's stat total. Fielding costs half: over 1,600 simulated games a point of it
 * wins about half as much as a point of batting. At full price, giving up every glove for
 * bigger bats won two games in three.
 */
export function hitterStatTotal({ contact, power, speed, fielding }: HitterStats): number {
  return contact + power + speed + Math.round(fielding / 2);
}

/**
 * True when a hitter's stats break the cap. A glove they came with never does on its own,
 * so nobody has to change a player whose estimated or imported glove is a good one.
 */
export function isHitterOverCap(stats: HitterStats, givenFielding: number): boolean {
  const bat = stats.contact + stats.power + stats.speed;
  if (bat <= HITTER_BAT_BUDGET && stats.fielding <= givenFielding) return false;
  return hitterStatTotal(stats) > HITTER_STAT_CAP;
}

/** The highest fielding a hitter can be saved with, or null when the bat alone is over budget. */
export function maxFielding(stats: HitterStats, givenFielding: number): number | null {
  const bat = stats.contact + stats.power + stats.speed;
  if (bat > HITTER_BAT_BUDGET) return null;
  return Math.max(givenFielding, Math.min(100, (HITTER_STAT_CAP - bat) * 2));
}

/** Returns the stat total for a pitcher (velocity + control + movement). */
export function pitcherStatTotal(velocity: number, control: number, movement: number): number {
  return velocity + control + movement;
}

/** Returns remaining budget for a pitcher, negative if over cap. */
export function pitcherRemaining(velocity: number, control: number, movement: number): number {
  return PITCHER_STAT_CAP - pitcherStatTotal(velocity, control, movement);
}
