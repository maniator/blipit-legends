import { waypoint } from "./battery";
import { type Assignment, relative, type stance } from "./defensiveStance";
import { interpolate } from "./field";
import type { Vec3 } from "./types";

/** Meet the ball with the bare hand just above the open mitt. The
 * fielder's shoulders move ahead of the hips as the knees bend. */
export function coverScoop(plant: Vec3, heading: number, sign: number, height: number) {
  return relative(plant, heading, { height: height + 0.18, forward: 0.565, left: -sign * 0.082 });
}

interface Exchange {
  p: number;
  heading: number;
  exchange: number;
  releaseAt: number;
}

/** The pivot man guards the back of the mitt before taking the ball. */
export function guardThrow(plant: Vec3, facing: number, sign: number, pocket: Vec3) {
  return relative(plant, facing, { height: pocket[1] - 0.105, forward: 0.46, left: -sign * 0.042 });
}

/** The fast part of the throw runs through the release marker. Use
 * matched tangents there so the hand never parks on the launch point. */
function arc(t: number, [a, b, c, d]: [Vec3, Vec3, Vec3, Vec3]): Vec3 {
  const mid = interpolate(b, c, t);
  return interpolate(
    interpolate(interpolate(a, b, t), mid, t),
    interpolate(mid, interpolate(c, d, t), t),
    t,
  );
}

/** Both hands meet during the transfer. The throwing arm cocks, releases
 * at the same point as the start of the ball flight, then crosses the body. */
export function throwHands(
  { motion, catchAt, pocket, run }: Assignment,
  { plant, facing, direction, sign, release, sidearm }: ReturnType<typeof stance>,
  { p, heading, exchange, releaseAt }: Exchange,
) {
  const gather = relative(plant, heading, {
    height: sidearm ? 1.02 : motion === "field" ? 0.928 : 1.28,
    forward: sidearm ? 0.6 : motion === "field" ? 0.617 : 0.433,
    left: motion === "field" && !sidearm ? -sign * 0.075 : 0,
  });
  const finish = run || sidearm ? 0.035 : 0.1;
  const glove = waypoint(p, [
    [catchAt, pocket],
    [exchange, gather],
    [releaseAt, relative(plant, direction, { height: 1.27, forward: 0.2, left: sign * 0.31 })],
  ]);
  const start = catchAt + 0.63 * (releaseAt - catchAt);
  const loaded = relative(plant, heading, {
    height: sidearm ? 1.27 : 1.62,
    forward: 0.16,
    left: -sign * (sidearm ? 0.58 : 0.492),
  });
  if (p < start) {
    if (p > exchange) {
      // Clear the chest before lifting the forearm. A direct line from
      // the glove to the ear folds the elbow against the rising shoulder.
      const draw = relative(plant, heading, {
        height: gather[1] - (motion === "field" ? 0.045 : 0.16),
        forward: 0.79,
        left: -sign * 0.38,
      });
      const wide = relative(plant, heading, {
        height: loaded[1] - 0.14,
        forward: 0.39,
        left: -sign * (sidearm ? 0.77 : 0.71),
      });
      return {
        glove,
        throwing: arc((p - exchange) / (start - exchange), [gather, draw, wide, loaded]),
      };
    }
    const protect =
      motion === "field"
        ? coverScoop(plant, facing, sign, pocket[1])
        : guardThrow(plant, facing, sign, pocket);
    return {
      glove,
      throwing: waypoint(p, [
        [catchAt, protect],
        [exchange, gather],
      ]),
    };
  }

  // Let the elbow lead while the ball lays back. The forearm then
  // accelerates forward and across the body. Keep the path behind an
  // overhand release higher than a low throw from a lateral pickup.
  const drive = releaseAt - start;
  const across = Math.min(0.49 * finish, drive * 0.79);
  const tangent = (weight: number) =>
    relative(release, direction, {
      height: release[1] - weight * (sidearm ? 0.052 : 0.14),
      forward: weight * 0.423,
      left: sign * weight * (sidearm ? 0.24 : 0.132),
    });
  if (p <= releaseAt) {
    const throwing = arc((p - start) / drive, [loaded, loaded, tangent(-1), release]);
    return { glove, throwing };
  }
  const cross = relative(plant, direction, { height: 0.925, forward: 0.665, left: sign * 0.239 });
  const throwing =
    p < releaseAt + across
      ? arc((p - releaseAt) / across, [release, tangent(across / drive), cross, cross])
      : waypoint(p, [
          [releaseAt + across, cross],
          [
            releaseAt + across + (finish - across) * 0.43,
            relative(plant, direction, { height: 0.802, forward: 0.464, left: sign * 0.12 }),
          ],
          [
            releaseAt + finish,
            relative(plant, direction, { height: 1.03, forward: 0.17, left: -sign * 0.24 }),
          ],
        ]);
  return { glove, throwing };
}
