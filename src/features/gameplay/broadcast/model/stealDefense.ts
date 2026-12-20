import { ATTEMPT, attemptTime } from "./actionClock";
import { type Assignment, relative, stance } from "./defensiveStance";
import { clamp01, distanceXZ, headingTo, interpolate, waypoint } from "./field";
import { easeBetween } from "./pitchMotion";
import { pose } from "./pose";
import { pursuit } from "./pursuit";
import { stealContact } from "./stealContact";
import type { AnimatedPlayer, BroadcastPlay, Vec3 } from "./types";

const LANE_CLEARANCE = 0.19;
const POCKET_LOW = 0.27;

// The rig holds its low tag from .42 to .70. Stay low until the mitt
// clears the runner, then stand as the second foot comes off the dirt.
function tagPhase(progress: number, rise: number) {
  if (rise > 0.24) return 0.7 + 0.3 * ((rise - 0.24) / 0.76);
  return 0.42 * progress + 0.28 * (rise / 0.24);
}

/** Set outside the lane, absorb the throw and sweep down to the leading
 * wrist or shoe. The short throw to third arrives before the one to second. */
export function stealDefense(
  a: Assignment,
  tag: Vec3,
  p: number,
  play: BroadcastPlay,
): AnimatedPlayer {
  const { catchAt, player, pocket } = a;
  const { plant, facing, sign } = stance(a);
  const side = a.base === 2 ? -1 : 1;
  plant[0] += side * LANE_CLEARANCE;
  plant[2] += LANE_CLEARANCE;
  const arrival = catchAt - 0.117;
  const route = pursuit(play, { player, p, destination: plant, facing, arrive: catchAt - 0.08 });
  const defense: NonNullable<AnimatedPlayer["defense"]> = { role: "cover" };
  // Ground the last stride on the same clay as the two receiving marks.
  const rise = clamp01((p - ATTEMPT.tag) / (0.995 - ATTEMPT.tag));
  defense.tagPlant = {
    center: plant,
    heading: facing,
    weight: easeBetween(p, catchAt - 0.075, catchAt - 0.018),
    recovery: rise,
  };
  if (p < arrival) return { ...route, defense };

  // The attempt clock changes slope mid-sweep at third. Interpolate in
  // elapsed time to avoid a hitch or a pause with the mitt at the belt.
  const start = attemptTime(play.kind, catchAt);
  const elapsed = attemptTime(play.kind, p) - start;
  const duration = attemptTime(play.kind, ATTEMPT.tag) - start;
  const progress = clamp01(elapsed / duration);
  const sweep = easeBetween(progress, 0, 1);
  const reach = easeBetween(p, arrival, catchAt);
  const caught = p >= catchAt;
  // The tag gesture replaces the receiving crouch as the knees flex.
  defense.ready = 1.65 * reach * (1 - sweep);

  // Keep the initial pull identical on either ruling. Only adjust for
  // the runner's final reach during the last part of the sweep.
  const target = easeBetween(p, ATTEMPT.catch, ATTEMPT.tag);
  // Rock back off the bag as soon as the tag lands, leaving room for
  // the runner's hands on the way up. Brake as the rear foot settles.
  const retreat = clamp01((p - ATTEMPT.tag) / 0.032);
  // Lean into the incoming ball while the cleats stay outside the lane.
  const shift =
    -(LANE_CLEARANCE - 0.063) * reach * (1 - sweep) +
    ((0.36 - distanceXZ(pocket, tag)) * 0.53 - LANE_CLEARANCE) * target +
    0.238 * retreat * (2 - retreat);
  const { position } = route;
  position[0] += side * shift;
  position[2] += shift;
  const angle = headingTo(position, tag) - sign * 0.32 - facing;
  const heading = caught
    ? facing + target * Math.atan2(Math.sin(angle), Math.cos(angle))
    : route.heading;
  let glove: Vec3;
  if (!caught) {
    const ready = relative(position, heading, { height: 0.85, forward: 0.29, left: sign * 0.32 });
    glove = interpolate(ready, pocket, reach);
  } else if (p < ATTEMPT.tag) {
    // Yield a few centimetres towards the chest as the web closes.
    const pull = 4 * sweep * (1 - sweep);
    // Follow a hooking shoe over the toe before dropping the web onto
    // the outside of the ankle. Keep the two base throws on one clock.
    const remaining = duration - elapsed;
    const slide = stealContact(play);
    const overToe =
      play.kind === "caught-stealing" && slide.hook
        ? 0.14 * (1 - easeBetween(remaining, 90, 300)) * easeBetween(remaining, 0, 90)
        : 0;
    glove = relative(interpolate(pocket, tag, target), facing, {
      forward: -0.07 * pull,
      left: sign * 0.035 * pull,
      height:
        pocket[1] - (pocket[1] - POCKET_LOW) * sweep + (tag[1] - POCKET_LOW) * target + overToe,
    });
    if (slide.style === "feet-first") {
      // Approach from outside to avoid cutting through the extended shin.
      const outside = 0.035 * 4 * target * (1 - target);
      glove[0] += side * outside;
      glove[2] += outside;
    }
  } else {
    glove = waypoint(p, [
      [ATTEMPT.tag, tag],
      [0.957, relative(position, heading, { height: 0.53, forward: 0.36, left: sign * 0.16 })],
      [0.976, relative(position, heading, { height: 0.84, forward: 0.4, left: sign * 0.19 })],
      [0.995, relative(position, heading, { height: 1.13, forward: 0.32, left: sign * 0.24 })],
    ]);
  }
  // Offer the bare hand beside the pocket, then extend it for balance.
  const throwing = relative(position, heading, {
    height: 0.82 + 0.22 * reach - 0.57 * sweep + 0.48 * rise,
    forward: 0.12 + 0.33 * reach - 0.04 * sweep - 0.16 * rise,
    left: -sign * (0.32 - 0.16 * reach + 0.27 * sweep - 0.13 * rise),
  });
  const actor = pose(player, {
    position,
    facing: relative(position, heading, { forward: 2 }),
    motion: p > catchAt ? "tag" : "catch",
    motionProgress: p > catchAt ? tagPhase(progress, rise) : reach * 0.5,
    hands: {
      glove,
      throwing,
      holding: caught ? "glove" : undefined,
      squeeze: clamp01(elapsed / 72),
      roll: caught ? Math.PI * clamp01((pocket[1] - glove[1]) / 0.7) : 0,
    },
  });
  return { ...actor, defense };
}
