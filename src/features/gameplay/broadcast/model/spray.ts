import { fnv1a } from "@storage/hash";

import { appearanceForId } from "./appearance";
import { BASES, distanceXZ, HOME, interpolate } from "./field";
import { flyoutTiming } from "./postContact";
import { rollFrom, wallRadius } from "./turf";
import type { BroadcastPlay, BroadcastPlayer, Vec3 } from "./types";

export const isBatted = (play: BroadcastPlay): boolean =>
  [
    "foul",
    "single",
    "double",
    "triple",
    "home-run",
    "groundout",
    "flyout",
    "double-play",
    "fielder-choice",
  ].includes(play.kind);

/** Use a visual-only hash for geometry unknown to the simulation. No gameplay RNG. */
export const sampleHash = (play: BroadcastPlay, purpose: string): number =>
  parseInt(
    fnv1a(`${play.before.teams.join(":")}:${play.after.pitchKey}:${play.kind}:${purpose}`),
    16,
  ) / 0xffffffff;

export const hitsBackstop = (play: BroadcastPlay) =>
  play.kind === "foul" && sampleHash(play, "backstop") < 0.44;

/** Aim a ground single at a gap in the actual alignment. Reject paths
 * straight through an infielder, including on a shifted diamond. */
function throughInfield(play: BroadcastPlay, direction: number) {
  let best = direction;
  let space = -1;
  for (const offset of [0, 0.085, -0.085, 0.16, -0.16]) {
    const angle = direction + offset;
    if (Math.abs(angle) > 0.76) continue;
    const x = Math.sin(angle),
      z = Math.cos(angle);
    let clearance = Infinity;
    for (const player of play.before.players) {
      if (player.role !== "pitcher" && player.role !== "fielder") continue;
      const [px, , pz] = player.position;
      if (pz < 45) clearance = Math.min(clearance, Math.abs(px * z - pz * x));
    }
    if (clearance > 3.5) return angle;
    if (clearance > space) {
      best = angle;
      space = clearance;
    }
  }
  return best;
}

/** First turf contact on a hit, last skip on a force or actual fly catch. */
export function landingPoint(play: BroadcastPlay): Vec3 {
  let angle = (sampleHash(play, "spray") * 2 - 1) * 0.735;
  const wall = wallRadius(angle);
  const bunt = play.bunt || play.sacrificeBunt;
  let distance: number;
  let height = 0.045;
  switch (play.kind) {
    case "foul": {
      const side = sampleHash(play, "foul-side") < 0.5 ? -1 : 1;
      // Leave room for the hop behind the on-deck circle and in front
      // of the angled screen. A farther ground target is under the seats.
      return hitsBackstop(play) ? [side * 3.9, 4.7, -17.5] : [side * 9.8, 0.045, -7.2];
    }
    case "groundout":
    case "double-play":
    case "fielder-choice":
      distance = bunt
        ? 8 + 7 * sampleHash(play, "ground-depth")
        : 20 + 18 * sampleHash(play, "ground-depth");
      if (play.forceBase === 2) angle *= bunt ? 0.45 : 0.75;
      break;
    case "flyout":
      distance =
        play.contact === "pop"
          ? 21 + 15 * sampleHash(play, "pop-depth")
          : play.contact === "deep"
            ? wall - 1.35 - 4 * sampleHash(play, "track")
            : play.contact === "line"
              ? 54 + 25 * sampleHash(play, "line-depth")
              : 54 + 35 * sampleHash(play, "fly-depth");
      height =
        play.contact === "line" && sampleHash(play, "dive") > 0.72
          ? 0.36
          : play.contact === "deep" && sampleHash(play, "warning") > 0.6
            ? 2.03
            : 1.41 + 0.32 * sampleHash(play, "reach");
      break;
    case "single":
      if (play.contact === "ground" && !bunt) angle = throughInfield(play, angle);
      distance = bunt
        ? 9 + 5 * sampleHash(play, "single-depth")
        : play.contact === "ground"
          ? 54 + 5 * sampleHash(play, "single-depth")
          : 51 + 14 * sampleHash(play, "single-depth");
      break;
    case "double":
      distance = Math.min(wall - 14, 75 + 16 * sampleHash(play, "double-depth"));
      break;
    case "triple":
      distance = Math.min(wall - 16, 82 + 12 * sampleHash(play, "triple-depth"));
      break;
    case "home-run":
      distance = wall + 0.4;
      height = 3.3 + 6 * sampleHash(play, "clearance");
      break;
    default:
      distance = 18;
  }
  const point: Vec3 = [Math.sin(angle) * distance, height, Math.cos(angle) * distance];
  if (play.kind === "flyout" || play.forceBase) {
    // The simulation supplied a catch, not a spray coordinate. Project
    // an unreachable visual-only point into the closest defender's range.
    const nearest = nearestFielder(play, point);
    if (nearest) {
      // Keep a charging first baseman clear of the pitcher's lane.
      // On a turn at second, give the pivot room behind the short hop.
      if (play.forceBase === 1 && nearest.slot === "1B") point[2] = Math.max(21.3, point[2]);
      if (play.forceBase === 2 && Math.abs(point[0]) < 7) point[2] = Math.min(33.5, point[2]);
      const meters = distanceXZ(nearest.position, point);
      if (play.kind === "flyout" && play.contact !== "line" && height < 1.95) {
        // Take the descending ball beside the cap. The higher, jumping
        // catches and the lower trajectories of liners retain their routes.
        const cap = 1.67 * appearanceForId(nearest.id).height;
        point[1] = Math.min(1.94, cap + 0.06 + 0.12 * sampleHash(play, "reach"));
      }
      if (play.kind === "flyout" && play.contact === "line" && height > 1) {
        // A low liner caught on the run can take the outfielder to a knee.
        // Infielders play the higher version of the same line above the cap.
        const reach = sampleHash(play, "dive");
        if (reach > 0.48 && nearest.position[2] > 50 && meters >= 8.5) point[1] = 0.52;
        if (reach > 0.48 && nearest.position[2] < 45) point[1] = 2.03;
      }
      const range =
        play.kind === "flyout" ? Math.min(32.5, flyoutTiming(play.contact).range) : 10.8;
      if (meters > range) {
        const [x, , z] = interpolate(nearest.position, point, range / meters);
        point[0] = x;
        point[2] = z;
      }
    }
    // Stay inside the range of a throw on the shorter clock to second.
    if (play.forceBase === 2 && !bunt) {
      const throwLength = distanceXZ(BASES[2], point);
      if (throwLength > 21) {
        const closer = interpolate(BASES[2], point, 21 / throwLength);
        return [closer[0], height, closer[2]];
      }
    }
  }
  return point;
}

function nearestFielder(play: BroadcastPlay, point: Vec3): BroadcastPlayer | undefined {
  // Let an infielder call off the pitcher on a reachable pop. Keep
  // short pops close to the mound, not every popup on the same arc.
  const distance = (p: BroadcastPlayer) =>
    distanceXZ(p.position, point) +
    (play.kind === "flyout" && play.contact === "pop" && p.role === "pitcher" ? 4 : 0);
  return play.before.players
    .filter((p) => p.role === "fielder" || p.role === "pitcher")
    .reduce<
      BroadcastPlayer | undefined
    >((nearest, p) => (!nearest || distance(p) < distance(nearest) ? p : nearest), undefined);
}

/** The receiver chases a moving ball to the pickup point. */
export function turfRun(play: BroadcastPlay) {
  if (play.kind !== "single" && play.kind !== "double" && play.kind !== "triple") return;
  const landing = landingPoint(play);
  const fence = wallRadius(Math.atan2(landing[0], landing[2])) - distanceXZ(landing, HOME);
  const carry = sampleHash(play, "carry");
  const meters =
    play.kind === "single"
      ? play.bunt
        ? 2.2
        : 13 + carry * 5
      : play.kind === "triple"
        ? fence + 12 + carry * 12
        : fence < 30 && carry > 0.44
          ? fence + 5 + carry * 7
          : Math.min(fence - 3, 22 + carry * 12);
  const height = 0.19;
  const run = rollFrom(landing, { carry: meters, height });
  const receiver = nearestFielder(play, run.pocket);
  const range =
    play.kind === "double"
      ? 36.5
      : play.contact === "ground" && play.kind === "single"
        ? 26.4
        : Infinity;
  if (receiver && distanceXZ(receiver.position, run.pocket) > range) {
    // On a short clock, take the earlier intersection with the rolling
    // ball's path. Do not steer the ball sideways to make a catch.
    const radius = distanceXZ(HOME, landing);
    const [x, , z] = receiver.position;
    const along = (x * landing[0] + z * landing[2]) / radius;
    const across = (x * landing[2] - z * landing[0]) / radius;
    const reach = Math.sqrt(Math.max(0, range ** 2 - across ** 2));
    const stop = Math.max(along - reach, Math.min(radius + meters, along + reach));
    return rollFrom(landing, { carry: Math.max(4, stop - radius), height });
  }
  return run;
}

export const selectedFielder = (play: BroadcastPlay, run = turfRun(play)) =>
  nearestFielder(play, run?.pocket ?? landingPoint(play));
