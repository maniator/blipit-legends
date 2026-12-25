import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { coachSpot, distance } from "@blipit/scene3d/field/geometry";

import { lastPart, wayOut } from "./dugoutWay";
import { routeLength } from "./route";

/** How coaches get from the dugout to their boxes, for them and for whoever throws across it. */

/** Metres a second. */
export const STROLL = 1.8;
export const SETS_OFF = 0.3;

/** Metres between the coaches when they are first seen. */
const APART = 1.4;

/** In front of the mound, clear of the plate and of the pitcher. */
const ACROSS: GroundPoint = [0, -8.5];

/** The coach with the shorter way goes first; the other one follows across the infield. */
const wholeWay = (team: 0 | 1, base: "first" | "third"): GroundPoint[] => {
  const post = coachSpot(base);
  const [inside, outside] = wayOut(team, `coach_${base}`);
  const crosses = Math.sign(outside[0]) !== Math.sign(post[0]);
  return crosses ? [inside, outside, ACROSS, post] : [outside, post];
};

/** Short breaks pick coaches up on the way to their boxes. */
export const walkOut = (team: 0 | 1, base: "first" | "third", ready: number): GroundPoint[] => {
  const metres = Math.max(0, ready - 2) * STROLL;
  const way = wholeWay(team, base);
  const start = lastPart(way, metres);
  // The other coach starts at the opening: never both on the same spot.
  if (way.length < 3 || distance(start[0], way[1]) >= APART) return start;
  const outside = way.slice(1);
  return lastPart(outside, routeLength(outside) - APART);
};

/** When the coach with the longer walk is between the mound and the plate, if ever. */
export const coachCrosses = (team: 0 | 1, ready: number): number | null => {
  const route = walkOut(team, team === 1 ? "third" : "first", ready);
  const i = route.findIndex((point) => distance(point, ACROSS) < 0.01);
  return i > 0 ? SETS_OFF + routeLength(route.slice(0, i + 1)) / STROLL : null;
};
