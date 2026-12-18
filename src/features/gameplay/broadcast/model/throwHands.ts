import { waypoint } from "./battery";
import { type Assignment, relative, type stance } from "./defensiveStance";

interface Exchange {
  p: number;
  heading: number;
  exchange: number;
  releaseAt: number;
}

/** Both hands meet during the transfer. The throwing arm cocks, releases
 * at the same point as the start of the ball flight, then crosses the body. */
export function throwHands(
  { motion, catchAt, pocket, run }: Assignment,
  { plant, facing, direction, sign, release, sidearm }: ReturnType<typeof stance>,
  { p, heading, exchange, releaseAt }: Exchange,
) {
  const gather = relative(plant, heading, {
    height: sidearm ? 1.02 : run ? 1.12 : 1.28,
    forward: 0.39,
  });
  const finish = run || sidearm ? 0.035 : 0.1;
  const glove = waypoint(p, [
    [catchAt, pocket],
    [exchange, gather],
    [releaseAt, relative(plant, direction, { height: 1.27, forward: 0.2, left: sign * 0.31 })],
  ]);
  const throwing = waypoint(p, [
    [
      catchAt,
      relative(plant, facing, {
        height: motion === "field" ? 0.7 : 1.19,
        forward: 0.26,
        left: -sign * 0.29,
      }),
    ],
    [exchange, gather],
    [
      catchAt + 0.63 * (releaseAt - catchAt),
      relative(plant, direction, {
        height: sidearm ? 1.27 : 1.68,
        forward: 0.08,
        left: -sign * (sidearm ? 0.58 : 0.38),
      }),
    ],
    [releaseAt, release],
    [
      releaseAt + 0.56 * finish,
      relative(plant, direction, { height: 1.16, forward: 0.43, left: sign * 0.13 }),
    ],
    [
      releaseAt + finish,
      relative(plant, direction, { height: 1.03, forward: 0.17, left: -sign * 0.24 }),
    ],
  ]);
  return { glove, throwing };
}
