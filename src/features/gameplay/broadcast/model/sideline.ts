import { clamp01, distanceXZ, headingTo, HOME, interpolate, MOUND, moundHeight } from "./field";
import { directionPoint, pose, stepDistance, stride, turn } from "./pose";
import type { AnimatedPlayer, BroadcastPlayer, BroadcastSnapshot, Vec3 } from "./types";

type Team = 0 | 1;
export const teamSide = (team: Team) => (team === 0 ? 1 : -1);
/** Same foul-line coordinates as stadium/teamAreas. Home is on the first-base side. */
function sidePoint(side: number, along: number, outside: number): Vec3 {
  return [side * (along + outside) * Math.SQRT1_2, 0, (along - outside) * Math.SQRT1_2];
}
export const dugout = (team: Team, far = false) => sidePoint(teamSide(team), far ? 26.8 : 12, 8.65);
/** Bend around the padded end post and into the aisle in front of the
 * bench. The final step is hidden behind the equipment bay at either gate. */
export function dugoutAisle(team: Team, far: boolean, t: number) {
  const bend = 1 - Math.cos((t * Math.PI) / 2);
  return sidePoint(
    teamSide(team),
    far ? 26.8 - 1.86 * bend : 12 + 1.86 * bend,
    8.65 + 1.03 * Math.sin((t * Math.PI) / 2),
  );
}
export const onDeck = (team: Team) => sidePoint(teamSide(team), 7.8, 9.4);
export const benchMark = (
  team: Team,
  { along, outside, height = 0.095 }: { along: number; outside: number; height?: number },
): Vec3 => {
  const [x, , z] = sidePoint(teamSide(team), along, outside);
  return [x, height, z];
};
export const inHole = (team: Team) => benchMark(team, { along: 17.18, outside: 9.33 });
export const equipmentBay = (team: Team) => benchMark(team, { along: 23.55, outside: 9.57 });
export const railCoach = (team: Team) => benchMark(team, { along: 16.44, outside: 8.72 });
// Start just outside the plate end of the bullpen screen.
export const bullpen = (team: Team) => sidePoint(teamSide(team), 33.35, 4.1);

export function coaches(team: Team, color: string): BroadcastPlayer[] {
  const coach = (slot: string, position: Vec3): BroadcastPlayer => ({
    id: `broadcast:${team}:${slot}`,
    slot,
    team,
    color,
    position,
    name: "Coach",
    role: "coach",
    number: 0,
    handedness: "R",
    heading: headingTo(position, MOUND),
  });
  return [
    coach("first-coach", sidePoint(-1, 27.43, 5.5)),
    coach("third-coach", sidePoint(1, 27.43, 5.5)),
    { ...coach("dugout", railCoach(team)), heading: headingTo(railCoach(team), inHole(team)) },
  ];
}

export function sidelinePose(player: BroadcastPlayer, progress: number) {
  if (player.slot === "on-deck") return pose(player, { motion: "prepare" });
  if (player.slot === "in-hole")
    return { ...pose(player, { motion: "walk", hands: { carryBat: true } }), strideWeight: 0 };
  if (player.slot === "dugout") return pose(player);
  const phase = (progress + (player.slot === "third-coach" ? 0.25 : 0)) * Math.PI * 2;
  const [x, y, z] = player.position;
  const position: Vec3 = [x, y, z];
  const facing: Vec3 = [Math.sin(phase) * 5, 0, 8];
  // Keep the base coaches planted in their boxes.
  const lift = (1 - Math.cos(phase)) / 2;
  const side = Math.sign(x);
  return pose(player, {
    position,
    facing,
    hands: {
      throwing: [x - side * 0.44, 1 + lift * 0.5, z + side * 0.16],
    },
  });
}

export function sidelineActors(snapshot: BroadcastSnapshot, progress: number) {
  return snapshot.sideline?.map((player) => sidelinePose(player, progress)) ?? [];
}

interface Steps {
  /** Opposing arcs for a route behind home and in front of the on-deck circle. */
  bend?: number;
  start?: number;
  stop?: number;
  fromHeading?: number;
  toHeading?: number;
  strideOffset?: number;
}

/** Unwind the same grip the hitter uses to settle. Turn on planted
 * cleats before the first step with a bat over the rear shoulder. */
export function releaseBat(
  player: BroadcastPlayer,
  start: BroadcastPlayer,
  toward: number,
  p: number,
) {
  const actor = pose(player, { position: start.position, motion: "settle", motionProgress: 1 - p });
  return turn(actor, start.heading, toward, p);
}

/** Shared by the actual gait and the lightweight dugout spacing pass. */
export function routePoint(
  from: Vec3,
  to: Vec3,
  t: number,
  lane: number,
  length: number,
  bend = 0,
) {
  const position = interpolate(from, to, t);
  const offset = (lane * Math.sin(t * Math.PI) + bend * Math.sin(2 * t * Math.PI)) / length;
  position[0] -= (to[2] - from[2]) * offset;
  position[2] += (to[0] - from[0]) * offset;
  return position;
}

/** Move along a route by distance, with a lateral offset for passing traffic. */
export function travel(
  player: BroadcastPlayer,
  from: Vec3,
  to: Vec3,
  progress: number,
  motion: "run" | "walk",
  lane = 0,
  carryBat = false,
  steps?: Steps,
): AnimatedPlayer {
  const { start = 0, stop = 0, fromHeading, toHeading, strideOffset = 0 } = steps ?? {};
  const t = stepDistance(progress, start, stop);
  const length = distanceXZ(from, to);
  if (length < 0.015) return pose(player, { position: to, facing: directionPoint(player) });
  const dx = to[0] - from[0],
    dz = to[2] - from[2];
  const bend = steps?.bend ?? 0;
  const position = routePoint(from, to, t, lane, length, bend);
  position[1] = moundHeight(position[0], position[2]);
  const tangent =
    (Math.PI * (lane * Math.cos(t * Math.PI) + 2 * bend * Math.cos(2 * t * Math.PI))) / length;
  const facing: Vec3 = [position[0] + dx - dz * tangent, 0, position[2] + dz + dx * tangent];
  const actor = pose(player, {
    position,
    facing,
    motion,
    hands: carryBat ? { carryBat: true } : undefined,
    motionProgress: (strideOffset + stride(from, position, motion === "walk")) % 1,
  });
  const startStep = start > 0 ? clamp01(progress / start) : 1;
  const endStep = stop > 0 ? clamp01((1 - progress) / stop) : 1;
  if (start || stop) actor.strideWeight = Math.min(startStep, endStep);
  if (fromHeading !== undefined && startStep < 1)
    return turn(actor, fromHeading, actor.heading, startStep);
  if (toHeading !== undefined && endStep < 1) return turn(actor, toHeading, actor.heading, endStep);
  return actor;
}

export function waiting(player: BroadcastPlayer) {
  if (player.slot === "on-deck" || player.slot === "in-hole" || player.role === "coach")
    return sidelinePose(player, 0);
  if (player.role === "batter") return pose(player, { motion: "prepare" });
  if (player.role === "catcher") return pose(player, { motion: "receive", facing: MOUND });
  if (player.role === "runner")
    return pose(player, {
      motion: "lead",
      facing: MOUND,
      hands: player.base ? { leadStep: { base: player.base, length: 0, drive: 0 } } : undefined,
    });
  return pose(player, { facing: player.role === "pitcher" ? HOME : directionPoint(player) });
}
