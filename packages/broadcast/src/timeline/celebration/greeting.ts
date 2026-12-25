import type { GroundPoint, Vec3 } from "@blipit/scene3d/field/geometry";
import { distance, yawToward } from "@blipit/scene3d/field/geometry";
import type { MotionName } from "@blipit/scene3d/motion/types";

import type { ActorDraft } from "../actorDraft";
import { offsetBy } from "../route";

/** Between the middle of the way and the people lining it, metres. */
const LANE = 0.8;
/** A hand meets another this far ahead of the walker's chest. */
const AHEAD = 0.3;
/** Seconds for an arm to come up to a slap and drop again. */
const ARM = 0.55;

/** Two palms touch; they do not go through each other. */
const PALM = 0.03;

const nearer = (point: Vec3, to: GroundPoint, metres: number): Vec3 => {
  const away = Math.max(1e-6, distance([point[0], point[2]], to));
  return [
    point[0] + ((to[0] - point[0]) * metres) / away,
    point[1],
    point[2] + ((to[1] - point[2]) * metres) / away,
  ];
};

/** Whichever hand is on that side of the body, by what the reach system calls it. */
export const handOn = (actor: ActorDraft, side: "left" | "right"): "glove" | "throwing" =>
  (side === "right") === (actor.track.throws === "R") ? "throwing" : "glove";

/** Where the `n`th person in a line along `from`→`to` stands, alternating sides. */
export const lineSpot = (
  [from, to]: readonly [GroundPoint, GroundPoint],
  n: number,
  spacing: number,
): { at: GroundPoint; yaw: number; side: "left" | "right" } => {
  const heading = yawToward(from, to);
  const side = n % 2 ? "left" : "right";
  const out = side === "left" ? 1 : -1;
  // Turned a little toward whoever is coming.
  return {
    at: offsetBy(from, heading, out * LANE, n * spacing),
    yaw: heading - out * (Math.PI / 2) + out * -0.5,
    side,
  };
};

/** When a walker who is on the way is level with a point. */
const levelAt = (
  walker: ActorDraft,
  point: GroundPoint,
  { from, until, heading }: { from: number; until: number; heading: number },
): number => {
  const past = (t: number): boolean => {
    const { at } = walker.where(t);
    const along = (point[0] - at[0]) * Math.sin(heading) + (point[1] - at[1]) * Math.cos(heading);
    return along < AHEAD;
  };
  let [lo, hi] = [from, until];
  while (hi - lo > 0.02) {
    const mid = (lo + hi) / 2;
    if (past(mid)) hi = mid;
    else lo = mid;
  }
  return hi;
};

interface Passing {
  heading: number;
  from: number;
  until: number;
  /** What the person standing there does next. */
  then: MotionName;
}

/** Somebody standing in line gives a passing teammate a high five. Returns when hands meet. */
export const slap = (
  walker: ActorDraft,
  greeter: ActorDraft,
  side: "left" | "right",
  { heading, from, until, then }: Passing,
): number => {
  const place = greeter.where(Math.max(from, greeter.arrival));
  const touch = greeter.markerPoint("high_five", "touch", place);
  const t = levelAt(walker, [touch[0], touch[2]], { from, until, heading });
  greeter.sync({ motion: "high_five", marker: "touch", at: t, then });
  walker.reach(handOn(walker, side), t, nearer(touch, walker.where(t).at, PALM), ARM, "high_five");
  return t;
};
