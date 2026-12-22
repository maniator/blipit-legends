import type { Vec3 } from "@feat/broadcast/field/geometry";

import { aisleAt, type Seat, SECTIONS } from "../stands";
import type { Walker } from "./walkers";

/** Who has to make room for a viewer who took a seat in the stands. */

/** Seats this close stay empty all round: beside, in front, behind and at each corner. */
const ELBOW_ROOM = 1;
/** The same for whoever has the viewer in front of them, and claps at arm's length over their head. */
const CLAPPING = 1.36;
/** Metres ahead, and radians beside the infield, kept free of heads. */
const CLEAR = 3;
const SPARE = (12 * Math.PI) / 180;
const SECOND_BASE = -38.8;
/** Someone on the stairs swings their arms this far from the middle of the aisle. */
const PASSING = 1.35;
/** Nobody who goes for a ball starts from closer than this, so nobody ends up in the viewer. */
const SCRAMBLING = 2.6;
const SAME_LEVEL = 2.5;

const apart = (seat: Seat, [x, y, z]: Vec3): number =>
  Math.abs(seat.y - y) > SAME_LEVEL ? Infinity : Math.hypot(seat.x - x, seat.z - z);

/** Whether someone in this seat would be in the lap, or in the way, of a viewer at `spot`. */
export const blocks = (seat: Seat, spot: Vec3): boolean => {
  const metres = apart(seat, spot);
  if (metres > CLEAR) return false;
  const [x, , z] = spot;
  const reach = (x - seat.x) * Math.sin(seat.yaw) + (z - seat.z) * Math.cos(seat.yaw);
  if (metres < (reach > ELBOW_ROOM / 2 ? CLAPPING : ELBOW_ROOM)) return true;
  // Between the plate and second base, with a little to spare. People at the sides stay.
  const plate = Math.atan2(-x, -z);
  const turn = (angle: number): number => Math.atan2(Math.sin(angle - plate), Math.cos(angle - plate)); // prettier-ignore
  const second = turn(Math.atan2(-x, SECOND_BASE - z));
  const own = turn(Math.atan2(seat.x - x, seat.z - z));
  return own > Math.min(0, second) - SPARE && own < Math.max(0, second) + SPARE;
};

export const mayScramble = (seat: Seat, spot: Vec3): boolean => apart(seat, spot) > SCRAMBLING;

/** Whether this walker's stairs pass right beside `spot`. */
export const brushesPast = (walker: Pick<Walker, "section">, [x, y, z]: Vec3): boolean => {
  const section = SECTIONS[walker.section]!;
  return section.rows.some((row) => {
    if (Math.abs(row.y - y) > SAME_LEVEL) return false;
    return [0, 0.5].some((share) => {
      const aisle = aisleAt(section, row.out + share * section.tier.tread);
      return Math.hypot(aisle.x - x, aisle.z - z) < PASSING;
    });
  });
};

/** People who came with somebody whose seat is now empty: nobody left to talk to or lean on. */
export const leftAlone = (
  people: readonly { party: number }[],
  away: ReadonlySet<number>,
): Set<number> =>
  new Set(
    [...away].flatMap((i) =>
      [i - 1, i + 1].filter((k) => !away.has(k) && people[k]?.party === people[i]!.party),
    ),
  );
