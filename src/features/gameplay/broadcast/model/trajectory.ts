import { fnv1a } from "@storage/hash";

import { BASES, clamp01, distanceXZ, HOME, interpolate } from "./field";
import type { BroadcastPlay, BroadcastPlayer, Vec3 } from "./types";

const CONTACT: Vec3 = [0, 0.95, 0.22];
export const PITCH_CONTACT = 0.36;
export const RELEASE = 0.16;
export const CATCHER_GLOVE: Vec3 = [0, 0.85, -1.13];

export const ballRelease = (pitcher?: BroadcastPlayer): Vec3 => [
  pitcher?.handedness === "L" ? 0.65 : -0.65,
  2.08,
  17.1,
];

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

/** Outfield bounds agree with the original stadium layout (315' lines, 400' center field). */
export function landingPoint(play: BroadcastPlay): Vec3 {
  const angle = (sampleHash(play, "spray") * 2 - 1) * (Math.PI * 0.21);
  const wall = 121.92 - 25.91 * (Math.abs(angle) / (Math.PI / 4)) ** 1.7;
  let distance: number;
  let height = 0.045;
  switch (play.kind) {
    case "foul": {
      const side = sampleHash(play, "foul-side") < 0.5 ? -1 : 1;
      return [side * 27, 0.045, -8];
    }
    case "groundout":
    case "double-play":
    case "fielder-choice":
      distance = 20 + 16 * sampleHash(play, "ground-depth");
      break;
    case "flyout":
      distance =
        play.contact === "pop"
          ? 22
          : play.contact === "deep"
            ? wall - 3.5
            : play.contact === "line"
              ? 56
              : 44 + 25 * sampleHash(play, "fly-depth");
      height = 1.7;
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
  return [Math.sin(angle) * distance, height, Math.cos(angle) * distance];
}

export function selectedFielder(play: BroadcastPlay): BroadcastPlayer | undefined {
  const point = landingPoint(play);
  return play.before.players
    .filter((p) => p.role === "fielder" || p.role === "pitcher")
    .reduce<
      BroadcastPlayer | undefined
    >((nearest, p) => (!nearest || distanceXZ(p.position, point) < distanceXZ(nearest.position, point) ? p : nearest), undefined);
}

const arc = (from: Vec3, to: Vec3, t: number, height: number): Vec3 => {
  const u = clamp01(t);
  const point = interpolate(from, to, u);
  point[1] += 4 * height * u * (1 - u);
  return point;
};

const inGlove = (position: Vec3): Vec3 => [position[0], 1.35, position[2]];

/** Samples flight in world space. Catches and throw targets follow the supplied outcome. */
export function sampleBall(play: BroadcastPlay, progress: number): Vec3 {
  const p = clamp01(progress);
  const release = ballRelease(play.before.players.find((player) => player.role === "pitcher"));
  if (play.kind === "substitution" || play.kind === "shift" || play.intentionalWalk) return release;

  if (play.kind === "steal" || play.kind === "caught-stealing") {
    const target = inGlove(BASES[play.stealBase ?? 2]);
    return p < 0.42 ? CATCHER_GLOVE : arc(CATCHER_GLOVE, target, (p - 0.42) / 0.43, 3.4);
  }

  if (p < RELEASE) return release;
  const batted = isBatted(play);
  if (p < PITCH_CONTACT) {
    const u = clamp01((p - RELEASE) / (PITCH_CONTACT - RELEASE));
    const endpoint: Vec3 = batted
      ? CONTACT
      : play.kind === "ball" || play.kind === "walk"
        ? [0.63, 0.56, CATCHER_GLOVE[2]]
        : CATCHER_GLOVE;
    const position = interpolate(release, endpoint, u);
    const bend = Math.sin(Math.PI * u);
    if (play.pitchType === "curveball") position[1] += 0.38 * bend;
    if (play.pitchType === "slider") position[0] += 0.36 * bend;
    if (play.pitchType === "changeup") position[1] -= 0.18 * bend;
    return position;
  }
  if (!batted)
    return play.kind === "ball" || play.kind === "walk"
      ? [0.63, 0.56, CATCHER_GLOVE[2]]
      : CATCHER_GLOVE;

  const landing = landingPoint(play);
  const t = clamp01((p - PITCH_CONTACT) / 0.31);
  if (play.contact === "ground" && play.kind !== "foul") {
    const position = interpolate(CONTACT, landing, t);
    position[1] += Math.abs(Math.sin(t * Math.PI * 3)) * (1 - t) * 0.52;
    if (p < 0.67) return position;
    if (
      play.kind === "groundout" ||
      play.kind === "double-play" ||
      play.kind === "fielder-choice"
    ) {
      if (p < 0.69) return interpolate(landing, inGlove(landing), (p - 0.67) / 0.02);
      const forceBase =
        play.kind === "groundout"
          ? BASES[1]
          : BASES[play.before.players.some((runner) => runner.base === 1) ? 2 : 3];
      if (play.kind === "double-play" && p > 0.82)
        return arc(inGlove(forceBase), inGlove(BASES[1]), (p - 0.82) / 0.15, 0.9);
      return arc(inGlove(landing), inGlove(forceBase), (p - 0.69) / 0.13, 1.1);
    }
    return p < 0.82 ? arc(landing, inGlove(landing), (p - 0.67) / 0.15, 0.15) : inGlove(landing);
  }
  const apex =
    play.kind === "home-run" ? 27 : play.contact === "deep" ? 18 : play.contact === "line" ? 4 : 13;
  if (p < 0.67) return arc(CONTACT, landing, t, apex);
  if (play.kind === "flyout" || play.kind === "foul" || play.kind === "home-run") return landing;
  // A confirmed hit lands before being collected; unlike an out, it is never caught in flight.
  return arc(landing, inGlove(landing), (p - 0.67) / 0.2, 0.24);
}

export function initialBall(players: BroadcastPlayer[]): Vec3 {
  const pitcher = players.find((p) => p.role === "pitcher");
  return pitcher ? ballRelease(pitcher) : [...HOME];
}
