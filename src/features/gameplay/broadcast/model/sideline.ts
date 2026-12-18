import { clamp01, distanceXZ, headingTo, HOME, interpolate, MOUND } from "./field";
import { directionPoint, pose, stride } from "./pose";
import type { AnimatedPlayer, BroadcastPlayer, BroadcastSnapshot, Vec3 } from "./types";

type Team = 0 | 1;
export const teamSide = (team: Team) => (team === 0 ? 1 : -1);
/** Same foul-line coordinates as stadium/teamAreas. Home is on the first-base side. */
function sidePoint(side: number, along: number, outside: number): Vec3 {
  return [side * (along + outside) * Math.SQRT1_2, 0, (along - outside) * Math.SQRT1_2];
}
export const dugout = (team: Team, far = false) => sidePoint(teamSide(team), far ? 26.8 : 12, 8.65);
export const onDeck = (team: Team) => sidePoint(teamSide(team), 7.8, 9.4);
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
    coach("dugout", sidePoint(teamSide(team), 18.45, 8.9)),
  ];
}

export function sidelinePose(player: BroadcastPlayer, progress: number) {
  const deck = player.slot === "on-deck";
  const rail = player.slot === "dugout";
  const phase = (progress + (player.slot === "third-coach" ? 0.25 : rail ? 0.4 : 0)) * Math.PI * 2;
  const [x, y, z] = player.position;
  const position: Vec3 = [x, y, z + Math.sin(phase) * (deck ? 0.06 : 0.14)];
  const facing: Vec3 = [Math.sin(phase) * 5, 0, deck ? MOUND[2] : 8];
  if (deck) return pose(player, { motion: "prepare", motionProgress: progress, facing, position });
  // A signal toward the runner or an arm raised above the dugout rail.
  const lift = (1 - Math.cos(phase)) / 2;
  const side = Math.sign(x);
  return pose(player, {
    position,
    facing,
    hands: {
      throwing: [x - side * 0.44, 1 + lift * (rail ? 0.72 : 0.5), z + side * 0.16],
    },
  });
}

export function sidelineActors(snapshot: BroadcastSnapshot, progress: number) {
  return snapshot.sideline?.map((player) => sidelinePose(player, progress)) ?? [];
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
): AnimatedPlayer {
  const t = clamp01(progress);
  const length = distanceXZ(from, to);
  if (length < 0.015) return pose(player, { position: to, facing: directionPoint(player) });
  const perpendicular = (d: number) => (lane * Math.sin(d * Math.PI)) / length;
  const dx = to[0] - from[0],
    dz = to[2] - from[2];
  const position = interpolate(from, to, t);
  position[0] -= dz * perpendicular(t);
  position[2] += dx * perpendicular(t);
  // Match the 80cm flat top and the clay slope in stadium/field.
  const radius = distanceXZ(position, MOUND);
  position[1] =
    radius < 2.75 ? 0.025 + 0.225 * Math.cos((clamp01((radius - 0.8) / 1.95) * Math.PI) / 2) : 0;
  const turn = (lane * Math.PI * Math.cos(t * Math.PI)) / length;
  const facing: Vec3 = [position[0] + dx - dz * turn, 0, position[2] + dz + dx * turn];
  return pose(player, {
    position,
    facing,
    motion,
    hands: carryBat ? { carryBat: true } : undefined,
    motionProgress: stride(from, position, motion === "walk"),
  });
}

export function waiting(player: BroadcastPlayer) {
  if (player.slot === "on-deck" || player.role === "coach") return sidelinePose(player, 0);
  if (player.role === "batter") return pose(player, { motion: "prepare" });
  if (player.role === "catcher") return pose(player, { motion: "receive", facing: MOUND });
  if (player.role === "runner") return pose(player, { motion: "lead" });
  return pose(player, { facing: player.role === "pitcher" ? HOME : directionPoint(player) });
}
