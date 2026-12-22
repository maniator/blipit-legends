import type { GroundPoint } from "@feat/broadcast/field/geometry";
import { distance, dugoutDoor } from "@feat/broadcast/field/geometry";

import type { ActorRole } from "./types";

/**
 * How people get between the dugout and the field: through the openings at either end of the
 * rail. Whoever bats uses the one by the plate and fielders the other, so that the side going in
 * is out of the way of the hitters coming out.
 */

type Door = "plate" | "outfield";

export const doorFor = (role: ActorRole): Door =>
  /^(batter|on_deck|runner|relief|coach)/.test(role) ? "plate" : "outfield";

/** Metres between people waiting inside a door. */
const APART = 1;

/** Into the dugout, from the grass in front of the opening. */
export const wayIn = (team: 0 | 1, role: ActorRole): [GroundPoint, GroundPoint] => {
  const { outside, inside } = dugoutDoor(team, doorFor(role));
  return [outside, inside];
};

/** Out of the dugout, from the `place`th spot behind the opening. */
export const wayOut = (team: 0 | 1, role: ActorRole, place = 0): GroundPoint[] => {
  const { outside, inside, along } = dugoutDoor(team, doorFor(role));
  const spot: GroundPoint = [
    inside[0] + along[0] * APART * place,
    inside[1] + along[1] * APART * place,
  ];
  return place > 0 ? [spot, inside, outside] : [inside, outside];
};

/** The last `metres` of a route. */
export const lastPart = (route: readonly GroundPoint[], metres: number): GroundPoint[] => {
  const kept = [route[route.length - 1]];
  let left = metres;
  for (let i = route.length - 1; i > 0; i -= 1) {
    const [a, b] = [route[i], route[i - 1]];
    const step = distance(a, b);
    if (step >= left) {
      const k = left / Math.max(1e-6, step);
      return [[a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k], ...kept];
    }
    kept.unshift(b);
    left -= step;
  }
  return kept;
};
