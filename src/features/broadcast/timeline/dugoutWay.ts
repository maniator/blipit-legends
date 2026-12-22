import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import {
  benchSpot,
  distance,
  dugoutDoor,
  dugoutSpot,
  onDeckSpot,
} from "@blipit/scene3d/field/geometry";
import type { ActorRole } from "@blipit/scene3d/timeline/types";

/**
 * How people get between the dugout and the field: through the openings at either end of the
 * rail. Whoever bats uses the one by the plate and fielders the other, so that the side going in
 * is out of the way of the hitters coming out.
 */

type Door = "plate" | "outfield";

export const doorFor = (role: ActorRole): Door =>
  /^(batter|on_deck|runner|relief|coach|mate)/.test(role) ? "plate" : "outfield";

/** Metres between people waiting inside a door. */
const APART = 1;

/** Into the dugout, from the grass in front of the opening. */
export const wayIn = (team: 0 | 1, role: ActorRole): [GroundPoint, GroundPoint] => {
  const { outside, inside } = dugoutDoor(team, doorFor(role));
  return [outside, inside];
};

/** On the bench side of the rail, at it, or in one of its openings. */
export const behindRail = (at: GroundPoint, team: 0 | 1): boolean => {
  const { outside, inside } = dugoutDoor(team, "plate");
  const [x, z] = [inside[0] - outside[0], inside[1] - outside[1]];
  const [front, back] = [(inside[0] + outside[0]) / 2, (inside[1] + outside[1]) / 2];
  return distance(at, dugoutSpot(team)) < 7 && (at[0] - front) * x + (at[1] - back) * z > -0.3;
};

/** Metres somebody walking by leaves the hitter in the on-deck circle. */
const DECK_BERTH = 1.7;

/** Into the dugout from the diamond, round the next hitter if they are in the way. */
export const wayHome = (from: GroundPoint, team: 0 | 1, role: ActorRole): GroundPoint[] => {
  const [outside, inside] = wayIn(team, role);
  if (behindRail(from, team)) return [inside];
  const deck = onDeckSpot(team);
  const metres = Math.max(1e-6, distance(from, outside));
  const [dx, dz] = [(outside[0] - from[0]) / metres, (outside[1] - from[1]) / metres];
  const [x, z] = [deck[0] - from[0], deck[1] - from[1]];
  const along = x * dx + z * dz;
  const aside = z * dx - x * dz;
  if (along < 1 || along > metres || Math.abs(aside) > DECK_BERTH) return [outside, inside];
  return [[deck[0], deck[1] - DECK_BERTH], outside, inside];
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

/** From a place in the dugout, between the bench and the rail, where nobody's legs are. */
export const alongBench = (from: GroundPoint, team: 0 | 1): GroundPoint => {
  const [bench, rail] = [false, true].map((standing) => benchSpot(team, { seat: 0, standing }).at);
  const side = Math.sign(bench[0]);
  const [x, z] = [(bench[0] + rail[0]) / 2, (bench[1] + rail[1]) / 2];
  const seat = ((from[0] - x) * side - (from[1] - z)) / 2;
  return [x + side * seat, z - seat];
};

/** Nearer than this to the opening, metres, nobody goes along the bench first. */
const BY_THE_DOOR = 1.5;

/** Out of the dugout from a seat: between the bench and the rail, past everyone's knees. */
export const wayFromSeat = (from: GroundPoint, team: 0 | 1, role: ActorRole): GroundPoint[] => {
  const out = wayOut(team, role);
  return distance(from, out[0]) < BY_THE_DOOR ? out : [alongBench(from, team), ...out];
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
