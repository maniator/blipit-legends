import { PITCH_CONTACT, pitcherStep, waypoint } from "./battery";
import { clamp01, distanceXZ, headingTo, interpolate } from "./field";
import { pose, stepDistance, stride, turn as turnPlayer } from "./pose";
import { travelFraction } from "./postContact";
import type {
  AnimatedPlayer,
  BroadcastPlay,
  BroadcastPlayer,
  HandTargets,
  PlayerMotion,
  Vec3,
} from "./types";

export const TAG_CONTACT = 0.945;
// The pivot releases at .88. At Realistic the 90-foot relay takes
// ~0.81 s, leaving ~0.27 s before the batter reaches first.
export const RELAY_CATCH = 0.955;
export interface Assignment {
  player: BroadcastPlayer;
  pocket: Vec3;
  source: Vec3;
  base?: number;
  catchAt: number;
  motion: Extract<PlayerMotion, "field" | "catch" | "jump" | "dive">;
  releaseAt?: number;
  throwTo?: Vec3;
  tag?: Vec3;
}

function relative(from: Vec3, heading: number, { left = 0, height = 0, forward = 0 }): Vec3 {
  const s = Math.sin(heading),
    c = Math.cos(heading);
  return [from[0] + c * left + s * forward, height, from[2] - s * left + c * forward];
}

/** Locate the fielder behind the receiving hand. Stay on the bag for
 * forces and leave room to drop the mitt across the path on a steal. */
function stance(a: Assignment) {
  const facing = headingTo(a.pocket, a.source);
  const forward =
    a.motion === "dive" ? -0.86 : a.motion === "field" ? -0.39 : a.base ? -0.18 : -0.36;
  const sign = a.player.handedness === "L" ? -1 : 1;
  const left = a.tag ? 0 : sign * (a.motion === "dive" ? -0.26 : -0.12);
  const plant = relative(a.pocket, facing, { forward, left });
  const direction = a.throwTo ? headingTo(plant, a.throwTo) : facing;
  const release = relative(plant, direction, { height: 1.68, forward: 0.52, left: -sign * 0.235 });
  return { plant, direction, release, facing, sign };
}

export const releasePoint = (a: Assignment) => stance(a).release;

const progress = (p: number, start: number, end: number) => clamp01((p - start) / (end - start));

export function fieldPlayer(a: Assignment, p: number, play: BroadcastPlay): AnimatedPlayer {
  const { player, catchAt, pocket, motion, releaseAt, tag } = a;
  const { plant, direction, release, facing, sign } = stance(a);
  // A relay infielder steps toward the outfield after release, clearing the
  // base for a held runner. Neither the throw origin nor its timing changes.
  if (a.base && releaseAt) plant[2] += 1.35 * progress(p, releaseAt, releaseAt + 0.1);
  const arrival = catchAt - (motion === "catch" ? 0.08 : 0.048);
  const origin = player.role === "pitcher" && !tag ? pitcherStep(PITCH_CONTACT) : player.position;
  const t = travelFraction(play, p, PITCH_CONTACT, arrival);
  // Shorten the last two steps and open the hips toward the incoming
  // ball while still moving. The receiving pose owns the exact contact.
  const stop = motion === "dive" ? 0 : !a.base && !releaseAt ? 0.12 : 0.055;
  const position = interpolate(origin, plant, stepDistance(t, 0, stop));
  if (p < arrival && distanceXZ(origin, plant) > 0.18) {
    const run = pose(player, {
      position,
      facing: plant,
      motion: "run",
      motionProgress: stride(origin, position),
    });
    const course = headingTo(origin, plant);
    if (stop) run.strideWeight = clamp01((1 - t) / (stop * 1.4));
    if (t < 0.2) return turnPlayer(run, player.heading, course, t / 0.2);
    return turnPlayer(run, course, facing, (t - 0.69) / 0.31);
  }

  const caught = p >= catchAt;
  const throwing = releaseAt !== undefined && p > catchAt;
  const tagging = tag && p > 0.85;
  const exchange = releaseAt ? catchAt + (releaseAt - catchAt) * 0.38 : Infinity;
  const turn = releaseAt
    ? progress(p, catchAt, exchange)
    : tag
      ? progress(p, 0.85, TAG_CONTACT)
      : 0;
  const rotate = tag ? headingTo(plant, tag) : direction;
  const delta = Math.atan2(Math.sin(rotate - facing), Math.cos(rotate - facing));
  const heading = facing + delta * turn;
  const squeeze = progress(p, catchAt, catchAt + 0.015);
  const hands: HandTargets = { squeeze };
  let action: PlayerMotion = motion;
  let phase = progress(p, arrival, catchAt) * 0.5;
  let glove = pocket;
  if (throwing) {
    const rising = motion === "field" && p < exchange;
    const arm = progress(p, motion === "field" ? exchange : catchAt, releaseAt);
    action = rising ? "field" : "throw";
    phase = rising ? 0.5 + 0.5 * turn : arm * 0.58 + 0.42 * progress(p, releaseAt, releaseAt + 0.1);
    const gather = relative(plant, direction, { height: 1.28, forward: 0.39 });
    glove = waypoint(p, [
      [catchAt, pocket],
      [exchange, gather],
      [releaseAt, relative(plant, direction, { height: 1.27, forward: 0.2, left: sign * 0.31 })],
    ]);
    hands.throwing = waypoint(p, [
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
        relative(plant, direction, { height: 1.68, forward: 0.08, left: -sign * 0.38 }),
      ],
      [releaseAt, release],
      [
        releaseAt + 0.056,
        relative(plant, direction, { height: 1.16, forward: 0.43, left: sign * 0.13 }),
      ],
      [
        releaseAt + 0.1,
        relative(plant, direction, { height: 1.03, forward: 0.17, left: -sign * 0.24 }),
      ],
    ]);
    hands.squeeze = squeeze * (1 - progress(p, exchange, releaseAt));
  } else if (tagging) {
    action = "tag";
    phase = turn * 0.55;
    glove = waypoint(p, [
      [catchAt, pocket],
      [TAG_CONTACT, tag],
    ]);
  } else if (caught) {
    // Allow a diving player time to absorb the landing and push up from
    // the grass while bringing the secured ball back toward the chest.
    const recover = progress(p, catchAt, catchAt + (motion === "dive" ? 0.28 : 0.15));
    phase = 0.5 + 0.5 * recover;
    glove = waypoint(recover, [
      [0, pocket],
      [0.22, relative(pocket, facing, { height: pocket[1] - 0.018, forward: -0.065 })],
      [1, relative(plant, facing, { height: 1.3, forward: 0.35, left: sign * 0.16 })],
    ]);
  }
  // The bare hand protects the pocket as the ball arrives. Hand off at
  // the exact same point used to start the relay, for either handedness.
  if (motion === "catch" && !throwing && !tagging) {
    const reach = progress(p, arrival, catchAt);
    const cradle = releaseAt || tag ? 0 : progress(p, catchAt, catchAt + 0.12);
    hands.throwing = relative(position, facing, {
      height: 0.89 + 0.3 * reach + 0.13 * cradle,
      forward: 0.09 + 0.17 * reach + 0.035 * cradle,
      left: -sign * (0.29 - 0.24 * cradle),
    });
  }
  if (motion === "dive") {
    // Keep the free palm planted under the shoulder until the lead knee
    // clears the ground. Carry the secured ball in the other hand.
    const brace = relative(plant, facing, { height: 0.006, forward: 0.5, left: -sign * 0.32 });
    hands.brace = progress(phase, 0.35, 0.55) * (1 - progress(phase, 0.66, 0.78));
    hands.throwing = waypoint(phase, [
      [0, relative(plant, facing, { height: 0.93, forward: 0.2, left: -sign * 0.3 })],
      [0.46, relative(plant, facing, { height: 0.14, forward: 0.75, left: -sign * 0.32 })],
      [0.56, brace],
      [0.66, brace],
      [0.75, relative(plant, facing, { height: 0.42, forward: 0.54, left: -sign * 0.31 })],
      [1, relative(plant, facing, { height: 0.88, forward: 0.24, left: -sign * 0.27 })],
    ]);
  }
  hands.glove = glove;
  if (motion === "field" || tagging) hands.roll = Math.PI * clamp01((1.08 - glove[1]) / 0.72);
  if (caught && (!releaseAt || p <= releaseAt))
    hands.holding = p <= exchange ? "glove" : "throwing";
  if (caught && a.base && (play.kind === "groundout" || play.kind === "fielder-choice")) {
    // Step back onto the infield after securing the force, so the hitter
    // can clip the outside edge of the bag without crossing the receiver.
    const clear = progress(p, catchAt + 0.01, 0.95);
    const retreat = clear * clear * (3 - 2 * clear);
    const dx = (a.base === 1 ? 0.29 : 0) * retreat;
    const dz = (a.base === 1 ? 0.29 : 0.8) * retreat;
    position[0] += dx;
    position[2] += dz;
    hands.glove = [glove[0] + dx, glove[1], glove[2] + dz];
    if (hands.throwing) {
      hands.throwing[0] += dx;
      hands.throwing[2] += dz;
    }
  }
  return pose(player, {
    position,
    facing: relative(plant, heading, { forward: 2 }),
    motion: action,
    motionProgress: phase,
    hands,
  });
}
