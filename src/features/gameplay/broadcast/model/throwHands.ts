import { waypoint } from "./battery";
import { type Assignment, relative, type stance } from "./defensiveStance";
import { interpolate } from "./field";
import type { Vec3 } from "./types";

/** Meet the ball with the bare hand just above the open mitt. The
 * fielder's shoulders move ahead of the hips as the knees bend. */
export function coverScoop(
  plant: Vec3,
  heading: number,
  sign: number,
  height: number,
  backhand: boolean,
) {
  // Leave the bare arm outside the bent knee until the transfer.
  if (backhand)
    return relative(plant, heading, { height: height + 0.295, forward: 0.42, left: -sign * 0.725 });
  return relative(plant, heading, { height: height + 0.18, forward: 0.565, left: -sign * 0.082 });
}

interface Exchange {
  p: number;
  heading: number;
  exchange: number;
  releaseAt: number;
  outfieldPhase?: number;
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
  { motion, catchAt, pocket, run, flipSeconds }: Assignment,
  { plant, facing, direction, sign, release, sidearm, backhand }: ReturnType<typeof stance>,
  { p, heading, exchange, releaseAt, outfieldPhase }: Exchange,
) {
  const gather = relative(plant, heading, {
    height: sidearm ? 1.02 : motion === "field" ? 0.928 : 1.28,
    forward: sidearm ? 0.6 : motion === "field" ? 0.617 : 0.433,
    left: motion === "field" && !sidearm ? -sign * 0.075 : 0,
  });
  const finish = run || sidearm ? 0.035 : 0.1;
  if (outfieldPhase !== undefined) {
    const phase = outfieldPhase;
    const point = (left: number, height: number, forward: number) =>
      relative(plant, heading, { left: sign * left, height, forward });
    // Lead with the glove, pull it back to the ribs as the belt
    // opens and keep it below the throwing arm on the follow-through.
    const glove = waypoint(phase, [
      [0, gather],
      [0.29, point(0.14, 1.34, 0.617)],
      [0.37, point(0.16, 1.36, 0.614)],
      [0.59, point(0.355, 1.055, 0.238)],
      [0.73, point(0.335, 1.035, 0.18)],
      [1, point(0.32, 0.98, 0.2)],
    ]);
    const loaded = point(-0.415, 1.635, -0.12);
    if (phase < 0.29)
      return {
        glove,
        throwing: arc(phase / 0.29, [
          gather,
          point(-0.48, 0.86, 0.76),
          point(-0.72, 1.39, 0.07),
          loaded,
        ]),
      };
    const cock = point(-0.4, 1.655, -0.145);
    if (phase < 0.4)
      return {
        glove,
        throwing: waypoint(phase, [
          [0.29, loaded],
          [0.4, cock],
        ]),
      };
    const tangent = (weight: number) =>
      relative(release, direction, {
        height: release[1] - weight * 0.11,
        forward: weight * 0.376,
        left: sign * weight * 0.128,
      });
    // Use the flight origin itself at release. Normalizing the animation
    // phase a second time can leave the last sample just short of 1.
    if (p === releaseAt) return { glove, throwing: release };
    if (p < releaseAt)
      return {
        glove,
        throwing: arc((phase - 0.4) / 0.18, [cock, cock, tangent(-1), release]),
      };
    const drive = (releaseAt - exchange) * (0.18 / 0.58);
    const cross = point(0.236, 0.865, 0.651);
    const across = 1.32 * drive;
    const throwing =
      p < releaseAt + across
        ? arc((p - releaseAt) / across, [release, tangent(across / drive), cross, cross])
        : waypoint(p, [
            [releaseAt + across, cross],
            [releaseAt + across + (finish - across) * 0.43, point(0.12, 0.81, 0.466)],
            [releaseAt + finish, point(-0.24, 1.03, 0.17)],
          ]);
    return { glove, throwing };
  }
  const glove = waypoint(p, [
    [catchAt, pocket],
    [exchange, gather],
    [releaseAt, relative(plant, direction, { height: 1.27, forward: 0.2, left: sign * 0.31 })],
  ]);
  if (flipSeconds && p > exchange) {
    // Lower the hand beside the hip. Swing up through the pocket and
    // finish with the fingers pointing along the throw to the bag.
    const point = (left: number, height: number, forward: number) =>
      relative(plant, heading, { left: sign * left, height, forward });
    const load = exchange + 0.7 * (releaseAt - exchange);
    const hip = point(-0.385, 0.81, 0.04);
    if (p <= load)
      return {
        glove,
        throwing: arc((p - exchange) / (load - exchange), [
          gather,
          point(-0.26, 0.947, 0.59),
          point(-0.42, 0.8, 0.14),
          hip,
        ]),
      };
    if (p <= releaseAt)
      return {
        glove,
        throwing: arc((p - load) / (releaseAt - load), [
          hip,
          hip,
          point(-0.38, 0.879, 0.35),
          release,
        ]),
      };
    const finishAt = releaseAt + 0.29 * finish;
    const high = point(-0.21, 1.26, 0.712);
    return {
      glove,
      throwing:
        p < finishAt
          ? arc((p - releaseAt) / (finishAt - releaseAt), [
              release,
              point(-0.25, 1.19, 0.736),
              high,
              high,
            ])
          : waypoint(p, [
              [finishAt, high],
              [releaseAt + finish, point(-0.29, 0.98, 0.19)],
            ]),
    };
  }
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
        ? coverScoop(plant, facing, sign, pocket[1], backhand)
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
            // A low throw carries the hips past the stride foot. Keep
            // the forearm ahead of the thigh until the leg has cleared.
            relative(plant, direction, {
              height: 0.802,
              forward: sidearm ? 0.52 : 0.464,
              left: sign * 0.12,
            }),
          ],
          [
            releaseAt + finish,
            relative(plant, direction, { height: 1.03, forward: 0.17, left: -sign * 0.24 }),
          ],
        ]);
  return { glove, throwing };
}
