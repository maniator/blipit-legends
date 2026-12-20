import { type Curve, GLOVE_CLOSE, mapTime } from "./actionClock";
import { catchRecovery, catchRun } from "./airCatch";
import type { Assignment } from "./defensiveStance";
import { clamp01, distanceXZ, headingTo } from "./field";
import { easeBetween } from "./pitchMotion";
import { phaseAfterContact, timeAfterContact, travelFraction } from "./postContact";
import { CATCH_COAST, originOf, pursuit, readAt, type Route } from "./pursuit";
import type { BroadcastPlay, Footprint, PursuitStep, PursuitSteps } from "./types";

/** Place alternating supports on the actual route. The clock advances
 * through the start and stop even where distance barely changes. Sample
 * each plant from its own instant so a replay needs no frame history. */
export function pursuitSteps(
  play: BroadcastPlay,
  route: Route,
  a: Assignment,
  plant?: number,
): PursuitSteps {
  const { player, destination, arrive, p } = route;
  const origin = originOf(player);
  const course = headingTo(origin, destination);
  const read = readAt(play, route);
  const start = timeAfterContact(play, read);
  const duration = timeAfterContact(play, arrive) - start;
  const distance = distanceXZ(origin, destination);
  const fly = route.through === "catch";
  // The middle of the run is about 25% faster than the average.
  // Add a crossover on the opening turn and two short adjustment
  // steps when braking into a scoop.
  const leftFirst = Math.sin(course - player.heading) <= 0;
  let strides = Math.max(8, Math.ceil(distance / 1.15));
  if (plant !== undefined) {
    // Line up a full step with the takeoff instead of arriving with
    // both feet side by side. The opposite leg is free to fold or lead.
    const at = travelFraction(play, plant, read, arrive);
    const parity = leftFirst === (player.handedness === "L") ? 0 : 1;
    const step = 2 * Math.round((1 + at * strides - parity) / 2) + parity;
    strides = (step - 1) / at;
  }
  const count = strides + (route.through ? 1 : 3);
  const chase: Curve = [
    [0, 0],
    [0.2, 1 + 0.2 * strides],
    [0.8, 1 + 0.8 * strides],
    [1, count],
  ];
  const { back, finish } = catchRecovery(a);
  const home = count + (back ? 12 : 9);
  const end = fly ? home : count;
  // The cutoff man comes to a standstill while signaling for the throw.
  const idle = fly || a.cutoffAt !== undefined;
  const runout: Curve = [
    [0, count],
    [CATCH_COAST, count + 3],
    [finish, home],
  ];
  const phase =
    !fly || p <= arrive
      ? mapTime(chase, travelFraction(play, p, read, arrive), 0)
      : mapTime(runout, p - arrive, 0);

  function footprint(n: number): Footprint {
    if (n <= 0) return { position: origin, heading: player.heading, speed: 0, stance: "ready" };
    // Finish with both shoes under the same settled pose.
    const last = plant === undefined && n >= end - 1;
    const step = last ? end : n;
    const at =
      step <= count
        ? phaseAfterContact(play, start + duration * mapTime(chase, step, 1))
        : arrive + mapTime(runout, step, 1);
    const run = pursuit(play, { ...route, p: at });
    const pose = step > count ? catchRun(a, run, destination, at - arrive).body : run;
    const through = !!route.through && step <= count && step > count / 2;
    return {
      position: pose.position,
      heading: pose.heading,
      side: Math.sin(pose.heading - course) ** 2,
      speed: last
        ? 0
        : clamp01(distance / 9) * Math.max(through ? 0.65 : 0, pose.strideWeight ?? 0),
      stance: last ? (idle ? "idle" : "scoop") : undefined,
    };
  }

  function step(first: number): PursuitStep {
    const n = first + 2 * Math.floor((phase - first) / 2);
    const from = footprint(n);
    const to = footprint(n + 2);
    // Sprinting allows flight between steps. Let the support windows
    // overlap as the player comes to a stop.
    const push = n < 0 ? 0 : n + 0.51 - 0.31 * from.speed;
    const land = n + 2 - (0.51 - 0.31 * to.speed);
    return { from, to, swing: clamp01((phase - push) / (land - push)) };
  }

  return {
    left: step(leftFirst ? 0 : 1),
    right: step(leftFirst ? 1 : 0),
    leftFirst,
    lowReach: plant === undefined ? undefined : easeBetween(p, plant - 0.085, plant + 0.012),
    phase,
    reach: fly
      ? easeBetween(p - arrive, -0.04, -0.003) * (1 - easeBetween(p - arrive, GLOVE_CLOSE, 0.065))
      : 0,
    settle: idle ? easeBetween(phase, end - 2, end) : 0,
  };
}
