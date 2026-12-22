import type { GroundPoint } from "@blipit/scene3d/field/geometry";
import { coachSpot, distance } from "@blipit/scene3d/field/geometry";

import { lastPart, wayOut } from "./dugoutWay";
import { routeLength } from "./route";

/** How coaches get from the dugout to their boxes, for them and for whoever throws across it. */

/** Metres a second on the way in, on the way out, and the most they do when time is short. */
export const STROLL = 1.8;
/** An easy jog, so that they are across before the pitcher gets loose. */
const JOGS_OUT = 2.5;
const HURRIED = 3.4;
export const SETS_OFF = 0.3;
/** Seconds before the pitcher comes set by which they are in their boxes. */
const EARLY = 1.6;

/** In front of the mound, clear of the plate and of the pitcher. */
const ACROSS: GroundPoint = [0, -8.5];

/** The coach with the longer way goes first and across the infield; the other one follows. */
const wholeWay = (team: 0 | 1, base: "first" | "third"): GroundPoint[] => {
  const post = coachSpot(base);
  const crosses = (team === 1) === (base === "third");
  const out = wayOut(team, `coach_${base}`, crosses ? 0 : 1);
  return crosses ? [...out, ACROSS, post] : [...out, post];
};

export interface CoachWalk {
  route: GroundPoint[];
  /** Seconds it takes. */
  seconds: number;
}

interface WalkOptions {
  ready: number;
  /** Picks them up on the way if a break is too short even for a jog. */
  edits: boolean;
}

export const walkOut = (
  team: 0 | 1,
  base: "first" | "third",
  { ready, edits }: WalkOptions,
): CoachWalk => {
  const time = Math.max(0.5, ready - SETS_OFF - EARLY);
  const way = wholeWay(team, base);
  const speed = Math.min(HURRIED, Math.max(JOGS_OUT, routeLength(way) / time));
  const route = edits ? lastPart(way, time * speed) : way;
  return { route, seconds: routeLength(route) / speed };
};

/** When the coach with the longer walk is between the mound and the plate, if ever. */
export const coachCrosses = (team: 0 | 1, options: WalkOptions): number | null => {
  const { route, seconds } = walkOut(team, team === 1 ? "third" : "first", options);
  const i = route.findIndex((point) => distance(point, ACROSS) < 0.01);
  return i > 0
    ? SETS_OFF + (routeLength(route.slice(0, i + 1)) * seconds) / routeLength(route)
    : null;
};
