import { type Curve, mapTime } from "./actionClock";
import { relative } from "./defensiveStance";
import { clamp01, distanceXZ, headingTo } from "./field";
import { easeBetween } from "./pitchMotion";
import { directionPoint } from "./pose";
import { phaseAfterContact, timeAfterContact, travelFraction } from "./postContact";
import { originOf, pursuit, readAt, type Route } from "./pursuit";
import type { AnimatedPlayer, BroadcastPlay, Footprint, PursuitSteps } from "./types";

const angle = (radians: number) => Math.atan2(Math.sin(radians), Math.cos(radians));

// Set both cleats just behind the hips with the toes open toward
// the knees. The same prints carry through the turn into the throw.
export const infieldScoop = { width: 0.336, z: -0.105, yaw: 0.15, spread: 0.21 };

/** Use a drop step to keep sight of a short grounder. Open the hips
 * further on a long chase. Keep the exact path and interception time. */
export function infieldSteps(
  play: BroadcastPlay,
  path: Route,
  route: AnimatedPlayer,
  barehand?: boolean,
): PursuitSteps {
  const { player, p, destination, facing, arrive } = path;
  const { heading } = player;
  const position = originOf(player);
  const course = headingTo(position, destination);
  const distance = distanceXZ(position, destination);
  const read = readAt(play, path);
  const start = timeAfterContact(play, read);
  const duration = timeAfterContact(play, arrive) - start;
  // Work in pairs, with the closing cleat under the hips before the
  // last foot opens into the scoop. Shorten the first and last steps.
  // A retreat needs shorter steps while the shoulders stay open to home.
  const retreat = Math.max(0, -Math.cos(course - heading)) * Math.min(3, 0.75 * distance);
  const count = 2 * Math.ceil((10 * duration + distance + retreat) / 2) + 1;
  const cadence: Curve = [
    [0, 0],
    [0.23, 0.23 * (count - 2) + 0.56],
    [0.67, 0.67 * (count - 2) + 0.56],
    [1, count],
  ];
  const travel = travelFraction(play, p, read, arrive);
  const phase = mapTime(cadence, travel, 0);
  const speed = clamp01(distance / (duration * 16));
  const drive = angle(course - heading);
  const leftFirst = drive < 0;
  const shuffle = 0.53 * Math.sin(drive);
  const open =
    shuffle + (Math.max(-2.1, Math.min(2.1, drive)) - shuffle) * easeBetween(speed, 0.32, 1);
  function turn(n: number) {
    const t = n / count;
    return (
      heading +
      open * easeBetween(t, 0, 0.18) +
      (angle(facing - heading) - open) * easeBetween(t, 0.71, 1)
    );
  }
  route.heading = turn(phase);
  route.facing = directionPoint(route);
  const low = (1 - easeBetween(speed, 0.75, 0.94)) * easeBetween(travel, 0, 0.14);
  route.strideWeight = (route.strideWeight ?? 1) * (0.23 + 0.77 * speed) * (1 - 0.74 * low);

  function mark(n: number): Footprint {
    if (n <= 0) return { position, heading, speed: 0, stance: "ready" };
    if (n >= count - 1)
      return { position: destination, heading: facing, speed: 0, stance: "scoop" };
    const at = phaseAfterContact(play, start + duration * mapTime(cadence, n, 1));
    const run = pursuit(play, { ...path, p: at });
    const yaw = turn(n);
    return {
      position: run.position,
      heading: yaw,
      side: Math.sin(course - yaw) ** 2,
      speed: speed * (run.strideWeight ?? 1),
    };
  }

  // A closing shuffle can put the insteps on top of each other. Spread
  // the two prints in the direction normal to the belt at the change
  // of support. The anchored scoop itself always keeps its original spot.
  function print(n: number): Footprint {
    const foot = mark(n);
    if (foot.stance) return foot;
    const other = n % 2 === 1 ? n + 1 : n - 1;
    const mate = mark(other);
    const yaw = turn((n + other) / 2);
    const side = n % 2 === (leftFirst ? 0 : 1) ? 1 : -1;
    function ankle(f: Footprint, sign: number) {
      const scoop = f.stance === "scoop";
      const width = scoop ? infieldScoop.width : 0.165 - 0.1 * f.speed + 0.12 * (f.side ?? 0);
      return relative(f.position, f.heading, {
        left: sign * width,
        forward: scoop ? infieldScoop.z : 0,
      });
    }
    const [x, , z] = ankle(foot, side);
    const [mx, , mz] = ankle(mate, -side);
    const gap = side * ((x - mx) * Math.cos(yaw) - (z - mz) * Math.sin(yaw));
    const fore = Math.abs((x - mx) * Math.sin(yaw) + (z - mz) * Math.cos(yaw));
    const width = Math.min(0.43, Math.max(0, 0.21 - gap)) * (1 - easeBetween(fore, 0.1, 0.42));
    foot.position = relative(foot.position, yaw, { left: side * width * (mate.stance ? 1 : 0.5) });
    return foot;
  }

  function step(first: number) {
    const n = first + 2 * Math.floor((phase - first) / 2);
    const from = print(n);
    const to = print(n + 2);
    // Overlap supports on shuffles. Only sprinting needs a flight phase.
    const push = n < 0 ? 0 : n + 0.51 - 0.23 * easeBetween(from.speed, 0.72, 0.95);
    const land = n + 2 - (0.51 - 0.23 * easeBetween(to.speed, 0.72, 0.95));
    return { from, to, swing: clamp01((phase - push) / (land - push)) };
  }
  return {
    infield: true,
    barehand,
    shuffle: low,
    left: step(leftFirst ? 0 : 1),
    right: step(leftFirst ? 1 : 0),
    leftFirst,
    phase,
    reach: 0,
    settle: easeBetween(travel, 0.65, 0.835),
  };
}
