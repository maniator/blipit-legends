import { clamp01, distanceXZ, interpolate } from "./field";
import { pose, stepDistance, turn } from "./pose";
import { benchMark, dugout, inHole, onDeck, travel, waiting } from "./sideline";
import type { AnimatedPlayer, BroadcastPlay, BroadcastPlayer, Vec3 } from "./types";

type Team = 0 | 1;
const smooth = (t: number) => clamp01(t) ** 2 * (3 - 2 * clamp01(t));

/** Measure the curve once by distance. The player passes behind the rail
 * post, turns through the opening and clears the solid end of the dugout. */
function circlePath(team: Team) {
  const points: Vec3[] = [inHole(team)];
  const lengths = [0];
  for (let i = 1; i <= 120; i++) {
    const along = 17.18 - ((17.18 - 7.8) * i) / 120;
    const outside =
      9.33 +
      0.34 * smooth((17.18 - along) / 0.81) -
      2.11 * smooth((12.87 - along) / 1.71) +
      1.84 * smooth((10.76 - along) / 2.96);
    const height = 0.095 * smooth((along - 11.48) / 1.03);
    const point = benchMark(team, { along, outside, height });
    lengths.push(lengths[i - 1] + distanceXZ(points[i - 1], point));
    points.push(point);
  }
  const length = lengths[lengths.length - 1];
  const gate = lengths.findIndex((_, i) => distanceXZ(points[i], dugout(team)) < 0.11);
  const at = (d: number) => {
    if (d >= length) return onDeck(team);
    const j = Math.max(
      1,
      lengths.findIndex((v) => v >= d),
    );
    return interpolate(
      points[j - 1],
      points[j],
      (d - lengths[j - 1]) / (lengths[j] - lengths[j - 1]),
    );
  };
  return { length, at, gate: lengths[gate] ?? length * 0.55 };
}

const paths = [circlePath(0), circlePath(1)];

// Allow the full weighted routine only when there is time to fit and
// remove the sleeve on the turf. A late arrival still gets a normal swing.
const open = { busy: false, arrival: 0.515, set: 0.58, rehearsal: 0.71, finish: 0.86 };
const occupied = { busy: true, arrival: 0.817, set: 0.882, rehearsal: 0.882, finish: 0.995 };

export function circleSchedule(play?: BroadcastPlay | null) {
  return play?.kind === "home-run" || (play?.kind === "flyout" && play.before.atBat === 1)
    ? occupied
    : open;
}

/** The in-hole player keeps the same bat, jersey and handedness all the
 * way to the circle. Opening lineups start at the gate instead. */
export function walkToCircle(
  player: BroadcastPlayer,
  { prior, t }: { prior?: AnimatedPlayer; t: number },
) {
  const path = paths[player.team];
  const start = prior ? 0 : path.gate;
  const distance = start + (path.length - start) * stepDistance(t, 0.095, 0.16);
  const actor = pose(player, {
    motion: "walk",
    motionProgress: ((distance - start) / 2.95) % 1,
    position: path.at(distance),
    facing: path.at(Math.min(path.length, distance + 0.15)),
    hands: { carryBat: true },
  });
  actor.strideWeight = clamp01(Math.min(t / 0.095, (1 - t) / 0.16));
  if (prior && t < 0.095) return turn(actor, prior.heading, actor.heading, t / 0.095);
  if (t > 0.84) return turn(actor, actor.heading, player.heading, (t - 0.84) / 0.16);
  return actor;
}

/** Enter from the far equipment bay after the previous hitter leaves. */
export function arriveInHole(
  player: BroadcastPlayer,
  { p, carryBat }: { p: number; carryBat: boolean },
) {
  if (p < 0.315) return;
  if (p >= 0.755) {
    const actor = waiting(player);
    // Keep the receiving arm free until it has closed on the handle.
    if (!carryBat && p < 0.86) actor.hands = undefined;
    return actor;
  }
  const from = benchMark(player.team, { along: 23.55, outside: 9.57 });
  const actor = travel(player, from, player.position, (p - 0.315) / 0.44, "walk", 0, carryBat, {
    start: 0.1,
    stop: 0.13,
    toHeading: player.heading,
  });
  actor.position[1] = player.position[1];
  return actor;
}
