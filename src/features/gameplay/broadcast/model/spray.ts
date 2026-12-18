import { fnv1a } from "@storage/hash";

import { distanceXZ, interpolate } from "./field";
import { flyoutTiming } from "./postContact";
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
const sampleHash = (play: BroadcastPlay, purpose: string): number =>
  parseInt(
    fnv1a(`${play.before.teams.join(":")}:${play.after.pitchKey}:${play.kind}:${purpose}`),
    16,
  ) / 0xffffffff;

export const hitsBackstop = (play: BroadcastPlay) =>
  play.kind === "foul" && sampleHash(play, "backstop") < 0.44;

/** Outfield bounds agree with the original stadium layout (315' lines, 400' center field). */
export function landingPoint(play: BroadcastPlay): Vec3 {
  const angle = (sampleHash(play, "spray") * 2 - 1) * (Math.PI * 0.21);
  const wall = 121.92 - 25.91 * (Math.abs(angle) / (Math.PI / 4)) ** 1.7;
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
      distance = 20 + 16 * sampleHash(play, "ground-depth");
      break;
    case "flyout":
      distance =
        play.contact === "pop"
          ? 21 + 15 * sampleHash(play, "pop-depth")
          : play.contact === "deep"
            ? wall - 3.5
            : play.contact === "line"
              ? 56
              : 44 + 25 * sampleHash(play, "fly-depth");
      // A shallow liner calls for an extension, a deep fly for a leap.
      height = play.contact === "line" ? 0.36 : play.contact === "deep" ? 2.03 : 1.7;
      break;
    case "single":
      distance = play.contact === "ground" ? 40 : 57 + 14 * sampleHash(play, "single-depth");
      break;
    case "double":
      distance = 88 + 12 * sampleHash(play, "double-depth");
      break;
    case "triple":
      distance = wall - 4;
      break;
    case "home-run":
      distance = wall + 13;
      height = 4;
      break;
    default:
      distance = 18;
  }
  const point: Vec3 = [Math.sin(angle) * distance, height, Math.cos(angle) * distance];
  if (play.kind === "flyout") {
    // The simulation supplied a catch, not a spray coordinate. Project
    // an unreachable visual-only point into the closest defender's range.
    const nearest = nearestFielder(play, point);
    if (nearest) {
      const meters = distanceXZ(nearest.position, point);
      const range = flyoutTiming(play.contact).range;
      if (meters > range) {
        const [x, , z] = interpolate(nearest.position, point, range / meters);
        return [x, height, z];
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

export const selectedFielder = (play: BroadcastPlay) => nearestFielder(play, landingPoint(play));
