import { screenLane } from "./bullpen";
import { distanceXZ } from "./field";
import { stepDistance } from "./pose";
import { dugout, routePoint, teamSide } from "./sideline";
import type { BroadcastPlayer, Vec3 } from "./types";

/** The occupied gate, side of the lane, and speed are identical in the
 * spacing pass and when the director seeks to any frame in the sequence. */
export function gateRoute(player: BroadcastPlayer, index: number) {
  if (
    player.role === "batter" ||
    player.role === "on-deck" ||
    player.role === "umpire" ||
    player.slot === "in-hole" ||
    player.slot === "dugout"
  )
    return;
  const nearCoach = player.role === "coach" && player.position[0] * teamSide(player.team) > 0;
  const gate = dugout(
    player.team,
    player.role === "fielder" || player.role === "runner" || nearCoach,
  );
  const length = Math.max(0.1, distanceXZ(player.position, gate));
  const speed = nearCoach ? 2.35 : length > 30 ? 6.8 : length > 10 ? 4.7 : 2.1;
  const ease = Math.min(nearCoach ? 0.58 : 0.37, (0.96 * speed) / length);
  const across = player.position[0] * gate[0] < 0;
  const preferred =
    across || player.slot === "2B" ? 1.6 : ((index % 3) - 1) * Math.min(1.5, length / 6);
  const side = teamSide(player.team);
  const lane =
    player.role === "fielder"
      ? -side * Math.max(-side * preferred, screenLane(gate, player.position))
      : preferred;
  return { gate, length, lane, ease, speed, duration: length / speed };
}

type Trace = (Vec3 | undefined)[];
const hz = 12;

/** Pick the earliest clear start, or the largest clearance if every
 * candidate is occupied. Wait in 1/3-second increments, up to four steps. */
function waitSteps(trace: Trace, occupied: Trace[]) {
  let best = -1,
    steps = 0;
  for (let wait = 0; wait <= 16; wait += 4) {
    let gap = Infinity;
    for (let i = 0; i < trace.length + wait && gap > best; i++) {
      const at = trace[Math.max(0, i - wait)];
      if (!at) continue;
      for (const path of occupied) {
        const other = path[i];
        if (!other) continue;
        const dx = at[0] - other[0],
          dz = at[2] - other[2];
        gap = Math.min(gap, dx * dx + dz * dz);
      }
    }
    if (gap > best) {
      best = gap;
      steps = wait;
    }
    if (best > 0.82 ** 2) break;
  }
  return steps;
}

/** Compute only world positions once per half, never a second set of
 * character poses. Keep the plate exchange fixed and stagger both teams. */
export function spaceGates(
  people: BroadcastPlayer[],
  seconds: number,
  fixedAt: (index: number, time: number) => Vec3 | undefined,
) {
  const count = Math.ceil((seconds * hz) / 2);
  const routes = people.map(gateRoute);
  const occupied: Trace[] = [];
  for (const [index, route] of routes.entries()) {
    if (!route) occupied.push(Array.from({ length: count }, (_, i) => fixedAt(index, i / hz)));
  }
  return routes.map((route, index) => {
    if (!route) return 0;
    const { duration, gate, ease, lane, length } = route;
    const player = people[index];
    const delay =
      player.role === "coach"
        ? player.position[0] * teamSide(player.team) > 0
          ? 0
          : 0.75
        : player.role === "pitcher"
          ? 0.62
          : player.role === "runner"
            ? (player.base ?? 1) * 0.24
            : (index % 4) * 0.17;
    const trace: Trace = [];
    for (let i = 0; i < count; i++) {
      const fraction = (i / hz - delay) / duration;
      if (fraction >= 1) break;
      trace.push(
        fraction <= 0
          ? player.position
          : routePoint(player.position, gate, stepDistance(fraction, ease, 0), lane, length),
      );
    }
    const wait = waitSteps(trace, occupied);
    for (let i = 0; i < wait; i++) trace.unshift(player.position);
    occupied.push(trace);
    return delay + wait / hz;
  });
}
