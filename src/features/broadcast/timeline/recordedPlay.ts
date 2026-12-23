import type { DefensivePosition, GroundPoint, Vec3 } from "@blipit/scene3d/field/geometry";
import { BASES, distance, fenceDistance, HOME, yawToward } from "@blipit/scene3d/field/geometry";
import { getMotionPoint, WALL_BEHIND } from "@blipit/scene3d/motion";
import type { MotionName } from "@blipit/scene3d/motion/types";
import { throwTime } from "@blipit/scene3d/timeline/ballistics";
import type { BattedBallRecord } from "@feat/gameplay/context/ballInPlay/record";

import { leadOf, quickestRelease, REACT } from "./handling";
import { offsetBy } from "./route";

/**
 * How a ball the simulator says was dived or jumped for, or simply caught, gets into the glove:
 * by whom, how, where and when are the simulator's. A dive or a leap is never made up here.
 */
export interface Secured {
  /** Seconds after contact. */
  time: number;
  at: Vec3;
  motion: MotionName;
  /** Facing, for whoever has the wall behind them. */
  yaw?: number;
  /** Which side of the body a dive goes to, in the fielder's own axes. */
  target?: Vec3;
}

export interface FielderAt {
  spot: GroundPoint;
  throws: "L" | "R";
  position: DefensivePosition;
}

const FEET = 0.3048;
/** Seconds after contact that a fielder sets off, and that the first step costs. */
const SETTING_OFF = REACT + 0.2;
/** Metres a second someone covers on the way to a ball, and flat out. */
const RUN = 6.4;
export const SPRINT = 7.6;
/** Metres from the wall within which a fielder ends up against it. */
const AT_WALL = 3;
const WALL_LEAP = 3.5;
/** Seconds more than the simulator's that a ball to the wall may take. */
const HANGS_UP = 0.9;
/** The same on the infield, where a liner that slowed down would float. */
const HOLDS_UP = 0.3;
/** Metres someone who catches it at a run needs to come to a stand. */
const PULLING_UP = 7;
/** Metres a fielder has to have run for a dive to go straight ahead. */
const OUT_OF_A_RUN = 2.2;
/** Reached for with the arm across the body. */
const BACKHAND: Vec3 = [-1.5, 0.35, 0.3];

export const recordedSpot = ({ x, y }: { x: number; y: number }): GroundPoint => [
  x * FEET,
  -y * FEET,
];

const catchOf = (motion: MotionName, throws: "L" | "R", target?: Vec3): Vec3 =>
  getMotionPoint(motion, "catch", { side: throws, target }) ?? [0, 1.5, 0.5];

/** `from` toward `to`, but no further than `most`. */
const within = (from: GroundPoint, to: GroundPoint, most: number): GroundPoint => {
  const k = Math.min(1, most / Math.max(0.01, distance(from, to)));
  return [from[0] + (to[0] - from[0]) * k, from[1] + (to[1] - from[1]) * k];
};

const angleOf = ([x, z]: GroundPoint): number => Math.atan2(x, -z);
const fenceAt = (angle: number): GroundPoint => {
  const metres = fenceDistance(angle);
  return [Math.sin(angle) * metres, -Math.cos(angle) * metres];
};

/** The nearest bit of wall: how far off, and which way someone with their back to it faces. */
const wallNear = (at: GroundPoint): { gap: number; yaw: number; foot: GroundPoint } => {
  const angle = angleOf(at);
  const [a, b] = [fenceAt(angle - 0.02), fenceAt(angle + 0.02)];
  const along = distance(a, b);
  // Into the field, square to the wall.
  const facing: GroundPoint = [-(b[1] - a[1]) / along, (b[0] - a[0]) / along];
  const wall = fenceAt(angle);
  const gap = (at[0] - wall[0]) * facing[0] + (at[1] - wall[1]) * facing[1];
  return {
    gap,
    yaw: Math.atan2(facing[0], facing[1]),
    foot: [at[0] - facing[0] * gap, at[1] - facing[1] * gap],
  };
};

/** With the back to the wall: the clip backs into it, so it starts a fixed way in front. */
const againstTheWall = (
  motion: "field_wall_catch" | "field_wall_leap",
  { spot, throws }: FielderAt,
  { ground, time }: { ground: GroundPoint; time: number },
): Secured | null => {
  const { foot, yaw } = wallNear(ground);
  const stand = offsetBy(foot, yaw, 0, WALL_BEHIND);
  // The wall is a long way off: the ball hangs up a moment longer if that is what it takes.
  const there = SETTING_OFF + distance(spot, stand) / SPRINT + leadOf(motion);
  if (there > time + HANGS_UP) return null;
  const [x, height, z] = catchOf(motion, throws);
  const at = offsetBy(stand, yaw, x, z);
  return { time: Math.max(time, there), at: [at[0], height, at[1]], motion, yaw };
};

/** Flat out after a ball: straight ahead out of a run, or to one side from where they stand. */
export const diveAt = (
  { spot, throws, position }: FielderAt,
  { ground, time, height }: { ground: GroundPoint; time: number; height?: number },
): Secured => {
  const ahead = catchOf("field_layout", throws);
  const running = Math.max(0, time - SETTING_OFF - leadOf("field_layout")) * SPRINT;
  const metres = distance(spot, ground);
  if (metres - ahead[2] > OUT_OF_A_RUN && running > OUT_OF_A_RUN) {
    const at = within(spot, ground, running + ahead[2]);
    return { time, at: [at[0], height ?? ahead[1], at[1]], motion: "field_layout" };
  }
  // To the side of someone who faces the plate, across the body or not.
  const yaw = yawToward(spot, HOME);
  const [dx, dz] = [ground[0] - spot[0], ground[1] - spot[1]];
  const left = dx * Math.cos(yaw) - dz * Math.sin(yaw);
  const glove = throws === "R" ? 1 : -1;
  const target: Vec3 | undefined =
    left * glove < 0 ? [BACKHAND[0] * glove, BACKHAND[1], BACKHAND[2]] : undefined;
  const [x, y, z] = catchOf("field_dive", throws, target);
  const side = Math.abs(x);
  const steps = Math.max(0, time - SETTING_OFF - leadOf("field_dive")) * RUN;
  const across = Math.sign(x) * Math.max(side, Math.min(Math.abs(left), side + steps));
  const at = offsetBy(spot, yaw, across, position === "P" ? 0.3 : z);
  return {
    time,
    at: [at[0], height ?? y, at[1]],
    motion: "field_dive",
    ...(target && { target }),
  };
};

/** A ball caught in the air, the way the simulator saw it. */
export const recordedCatch = (
  fielder: FielderAt,
  { effort, fieldedAt }: BattedBallRecord,
): Secured | null => {
  if (!effort || !fieldedAt) return null;
  const { spot, throws, position } = fielder;
  const longer = position.endsWith("F") ? HANGS_UP : HOLDS_UP;
  const ground = recordedSpot(fieldedAt);
  const time = Math.max(0.6, fieldedAt.time);
  if (effort === "dive") return diveAt(fielder, { ground, time });
  const { gap } = wallNear(ground);
  if (gap < (effort === "leap" ? WALL_LEAP : AT_WALL)) {
    const motion = effort === "leap" ? "field_wall_leap" : "field_wall_catch";
    const secured = againstTheWall(motion, fielder, { ground, time });
    if (secured) return secured;
  }
  // On the run if there is no time to get under it, and room to pull up in front of the wall.
  const metres = distance(spot, ground);
  const early = time - SETTING_OFF - leadOf("field_catch_high");
  const hurried = metres > 5 && (effort === "running" || metres > early * SPRINT);
  const running = hurried && time > 1.8 && gap > PULLING_UP;
  const motion = effort === "leap" ? "field_leap" : running ? "field_catch_run" : "field_catch_high"; // prettier-ignore
  const [x, height, z] = catchOf(motion, throws);
  const spare = Math.max(
    0,
    time + (running ? 0 : longer) - SETTING_OFF - (running ? 0 : leadOf(motion)),
  );
  const reached = within(spot, ground, spare * SPRINT + Math.hypot(x, z));
  // Room to pull up in front of the wall.
  const limit = fenceDistance(angleOf(reached)) - 1.5;
  const at = within(HOME, reached, limit);
  // On a bullet the hands go up as soon as anybody can react.
  const soonest = REACT + leadOf(motion);
  // Not quite there yet: it hangs up a moment longer.
  const there = running ? 0 : SETTING_OFF + leadOf(motion) + (metres - Math.hypot(x, z)) / SPRINT;
  return {
    time: Math.max(time, soonest, Math.min(there, time + longer)),
    at: [at[0], height, at[1]],
    motion,
  };
};

/** Seconds from contact to first base, on the picture's clock. */
export const TO_FIRST = 4.75;
/** Slowest that a ball still rolls to somebody, metres a second on the whole way. */
const DRIBBLES = 5;
/** Metres in front of the rubber that a delivery leaves a pitcher. */
const OFF_MOUND = 2;
/** How deep in front of the feet a grounder is picked up, metres. */
const LOW = 0.16;

/**
 * A ball on the ground to an infielder. For a hit the ball itself is what is late: `late` is by
 * how many seconds the throw to first misses the hitter, who runs on a fixed clock. So whoever has
 * it throws at once, instead of standing there until the runner is safe.
 */
export const recordedGrounder = (
  { spot, throws, position }: FielderAt,
  { fieldedAt }: BattedBallRecord,
  { late, fumbles }: { late: number | null; fumbles: number },
): Secured | null => {
  if (!fieldedAt) return null;
  const seen = recordedSpot(fieldedAt);
  // A pitcher has come down off the mound by then, and doesn't back up for a ball.
  const wanted = position === "P" ? within(HOME, seen, distance(spot, HOME) - OFF_MOUND) : seen;
  const motion = "field_ground";
  const depth = Math.max(3, distance(wanted, HOME));
  const released = quickestRelease(0, motion);
  const needed =
    late === null ? 0 : TO_FIRST + late - throwTime(distance(wanted, BASES[0])) - released;
  const slowest = Math.max(fieldedAt.time, depth / DRIBBLES);
  const time = Math.max(0.7, fieldedAt.time, Math.min(needed - fumbles, slowest));
  const [x, , z] = catchOf(motion, throws);
  const steps = Math.max(0, time - SETTING_OFF - leadOf(motion)) * RUN;
  const at = within(spot, wanted, steps + Math.hypot(x, z));
  if (distance(at, HOME) < 3) return null;
  // Across the body for whoever has it on the side of the throwing hand.
  const yaw = yawToward(spot, HOME);
  const left = (at[0] - spot[0]) * Math.cos(yaw) - (at[1] - spot[1]) * Math.sin(yaw);
  const backhand = position !== "C" && left * (throws === "R" ? 1 : -1) < -1.4;
  return { time, at: [at[0], LOW, at[1]], motion: backhand ? "field_backhand" : motion };
};
