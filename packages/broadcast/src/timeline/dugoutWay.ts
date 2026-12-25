import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import {
  benchSpot,
  distance,
  dugoutDoor,
  dugoutSpot,
  dugoutTunnel,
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

/** Metres between people coming out of the clubhouse in file. */
export const APART = 1.3;

/** `metres` past `to`, coming from `from`. */
const offsetAlong = (from: GroundPoint, to: GroundPoint, metres: number): GroundPoint => {
  const k = 1 + metres / distance(from, to);
  return [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
};

/** Into the dugout, from the grass in front of the opening. */
export const wayIn = (team: 0 | 1, role: ActorRole): [GroundPoint, GroundPoint] => {
  const { outside, inside } = dugoutDoor(team, doorFor(role));
  return [outside, inside];
};

/** From just inside a door to where nobody sees them any more. */
const wayBelow = (team: 0 | 1, role: ActorRole): [GroundPoint, GroundPoint] => {
  const { before, hidden } = dugoutTunnel(team, doorFor(role));
  return [before, hidden];
};

/** Off the field and out of sight: into the dugout and through the doorway at the back of it. */
export const wayOff = (team: 0 | 1, role: ActorRole): GroundPoint[] => [
  ...wayIn(team, role),
  ...wayBelow(team, role),
];

/** Metres from the middle of a dugout to the far end of the ways out of it. */
const IN_THERE = 9.5;

/** On the bench side of the rail, at it, or in one of its openings. */
export const behindRail = (at: GroundPoint, team: 0 | 1): boolean => {
  const { outside, inside } = dugoutDoor(team, "plate");
  const [x, z] = [inside[0] - outside[0], inside[1] - outside[1]];
  const [front, back] = [(inside[0] + outside[0]) / 2, (inside[1] + outside[1]) / 2];
  return (
    distance(at, dugoutSpot(team)) < IN_THERE && (at[0] - front) * x + (at[1] - back) * z > -0.3
  );
};

/** How far the back wall is from the floor in front of a doorway in it, metres. */
const TO_WALL = 0.8;
/** Behind the back wall of the dugout, where nobody sees them. */
export const isBelow = (at: GroundPoint, team: 0 | 1): boolean =>
  (["plate", "outfield"] as const).some((door) => {
    const { before, hidden } = dugoutTunnel(team, door);
    const [x, z] = [hidden[0] - before[0], hidden[1] - before[1]];
    const past = ((at[0] - before[0]) * x + (at[1] - before[1]) * z) / Math.hypot(x, z);
    return past > TO_WALL && distance(at, hidden) < 12;
  });

/** How deep in the dugout a place is, metres from the middle of the field at a right angle to the rail. */
const depthOf = ([x, z]: GroundPoint, team: 0 | 1): number =>
  (team === 1 ? x + z : z - x) * Math.SQRT1_2;
/** Metres in front of the middle of the bench that knees and feet need. */
const KNEES = 0.6;

/** Metres more room to one side with every metre away from the rail or the back wall. */
const OPENS_UP = 0.35;

/**
 * Where somebody can step aside to from a place on their way. Between the bench and the rail there
 * is little room, and nobody goes through either. Outside there is more with every step, so that
 * nobody jumps to one side as they come out.
 */
export const stepAside = (from: GroundPoint, to: GroundPoint, team: 0 | 1): GroundPoint => {
  if (distance(from, dugoutSpot(team)) > IN_THERE) return to;
  const [rail, bench] = [true, false].map((standing) =>
    depthOf(benchSpot(team, { seat: 0, standing }).at, team),
  );
  const was = depthOf(from, team);
  const least = Math.min(rail, was - Math.max(0, rail - was) * OPENS_UP);
  const most = Math.max(bench - KNEES, was + Math.max(0, was - bench - TO_WALL) * OPENS_UP);
  const depth = depthOf(to, team);
  const by = (Math.min(most, Math.max(least, depth)) - depth) * Math.SQRT1_2;
  return [to[0] + (team === 1 ? by : -by), to[1] + by];
};

/** Metres somebody walking by leaves the hitter in the on-deck circle. */
const DECK_BERTH = 1.7;

/** Into the dugout from the diamond, round the next hitter if they are in the way. */
export const wayHome = (from: GroundPoint, team: 0 | 1, role: ActorRole): GroundPoint[] => {
  const way = wayOff(team, role);
  const [outside] = way;
  if (behindRail(from, team)) return way.slice(1);
  const deck = onDeckSpot(team);
  const metres = Math.max(1e-6, distance(from, outside));
  const [dx, dz] = [(outside[0] - from[0]) / metres, (outside[1] - from[1]) / metres];
  const [x, z] = [deck[0] - from[0], deck[1] - from[1]];
  const along = x * dx + z * dz;
  const aside = z * dx - x * dz;
  if (along < 1 || along > metres || Math.abs(aside) > DECK_BERTH) return way;
  return [[deck[0], deck[1] - DECK_BERTH], ...way];
};

/** Out onto the field from behind the doorway, as the `place`th in file. */
export const wayOut = (team: 0 | 1, role: ActorRole, place = 0): GroundPoint[] => {
  const { outside, inside } = dugoutDoor(team, doorFor(role));
  const [before, hidden] = wayBelow(team, role);
  const deeper: GroundPoint[] = place > 0 ? [offsetAlong(before, hidden, APART * place)] : [];
  return [...deeper, hidden, before, inside, outside];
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
const BY_THE_DOOR = 3;

/** Out of the dugout from a seat: between the bench and the rail, past everyone's knees. */
export const wayFromSeat = (from: GroundPoint, team: 0 | 1, role: ActorRole): GroundPoint[] => {
  // Not far inside the doorway.
  if (isBelow(from, team)) return wayOut(team, role).slice(1);
  const out = wayOut(team, role).slice(-2);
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
