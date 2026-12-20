import { ATTEMPT, GATHER_SHARE, GLOVE_CLOSE } from "./actionClock";
import { airCatch } from "./airCatch";
import { waypoint } from "./battery";
import {
  type Assignment,
  carryPocket,
  GATHER_POSE,
  relative,
  RETURN_STEP,
  stance,
} from "./defensiveStance";
import { BASES, clamp01, distanceXZ, interpolate } from "./field";
import { infieldSteps } from "./infieldSteps";
import { approachRoll } from "./outfieldReturn";
import { easeBetween } from "./pitchMotion";
import { pose } from "./pose";
import { originOf, pursuit } from "./pursuit";
import { pursuitSteps } from "./pursuitSteps";
import { slideHands } from "./slideHands";
import { stealDefense } from "./stealDefense";
import { coverScoop, guardThrow, throwHands } from "./throwHands";
import type { AnimatedPlayer, BroadcastPlay, HandTargets, PlayerMotion } from "./types";

export const TAG_CONTACT = ATTEMPT.tag;
// The pivot releases at .88. At Realistic the 90-foot relay takes
// ~0.81 s, leaving ~0.27 s before the batter reaches first.
export const RELAY_CATCH = 0.955;
export { type Assignment, releasePoint } from "./defensiveStance";
const progress = (p: number, start: number, end: number) => clamp01((p - start) / (end - start));

export function fieldPlayer(a: Assignment, p: number, play: BroadcastPlay): AnimatedPlayer {
  const { player, catchAt, pocket, motion, releaseAt, tag, cutoffAt } = a;
  if (tag) return stealDefense(a, tag, p, play);
  const feet = stance(a);
  const { plant, direction, facing, sign } = feet;
  // Transfer weight to the back leg, stride at the target, then let
  // the hips travel over the lead cleat after the ball has left.
  const returning = (a.run || feet.sidearm) && releaseAt && p > catchAt;
  const gather = releaseAt ? progress(p, catchAt, releaseAt) : 0;
  const finish = releaseAt ? progress(p, releaseAt, releaseAt + (returning ? 0.035 : 0.1)) : 0;
  const step = returning
    ? RETURN_STEP * easeBetween(gather, 0.32, 1) + 0.38 * finish * (2 - finish)
    : 0;
  plant[0] += step * Math.sin(direction);
  plant[2] += step * Math.cos(direction);
  // A relay infielder steps toward the outfield after release, clearing the
  // base for a held runner. Neither the throw origin nor its timing changes.
  if (a.base && releaseAt) plant[2] += 1.35 * progress(p, releaseAt, releaseAt + 0.1);
  // The long roll of a double or triple stretches this part of the
  // clock. Begin the scoop about half a second before the actual take.
  const pickup =
    a.run && play.kind === "triple"
      ? 0.017
      : a.run && play.kind === "double"
        ? 0.025
        : motion === "jump" && play.contact === "line"
          ? 0.068
          : motion === "field"
            ? 0.059
            : 0.048;
  // On a liner, start the slide 600 ms before the take. Load the
  // throwing-side leg on the last step before the glove-side heel skids.
  const entry = motion === "slide" ? 0.084 : motion === "dive" ? 0.096 : a.base ? 0.055 : pickup;
  const arrival = catchAt - entry;
  const origin = originOf(player);
  const through =
    !a.base && !cutoffAt && (motion === "catch" || motion === "slide" || motion === "dive");
  const path = {
    player,
    p,
    destination: plant,
    facing,
    arrive: cutoffAt ?? (a.base ? catchAt - 0.022 : catchAt),
    fly: play.kind === "flyout" && (motion === "catch" || motion === "jump"),
    through: through ? motion : undefined,
  };
  const route = pursuit(play, path);
  const defense: NonNullable<AnimatedPlayer["defense"]> = { role: a.base ? "cover" : "pursuit" };
  if (a.base && p > catchAt - 0.15)
    defense.force = { base: a.base, phase: p - catchAt, facing, direction, relay: !!releaseAt };
  const position = route.position;
  if (cutoffAt) {
    defense.role = "cutoff";
    defense.signal = progress(p, cutoffAt - 0.06, cutoffAt) * (1 - progress(p, cutoffAt, arrival));
    if (p >= cutoffAt) route.motion = "idle";
  }
  const moving = distanceXZ(origin, plant) > 0.18;
  const grounder =
    moving && motion === "field" && !a.run && (player.role === "fielder" || a.barehand);
  const fly = through && motion === "catch";
  const low = motion === "dive" || motion === "slide";
  // Stay on the final two prints while rising with a held ball. On a
  // return, the step toward the cutoff takes over from these same prints.
  const rolling = a.run && (!releaseAt || p <= catchAt);
  if (moving && low && p < catchAt) {
    // Push off the throwing-side cleat, leaving the glove side free
    // to reach. Keep the final support on the actual running line.
    const plant = arrival + entry * (motion === "dive" ? 0.2 : 0.36);
    defense.steps = pursuitSteps(play, path, a, plant);
  } else if (
    moving &&
    player.role === "fielder" &&
    (fly || motion === "jump" || rolling || (cutoffAt && p < cutoffAt))
  )
    defense.steps = pursuitSteps(play, path, a);
  else if (grounder && p <= catchAt) defense.steps = infieldSteps(play, path, route, a.barehand);
  if (a.run && defense.steps)
    defense.steps.roller = easeBetween(p, arrival - 0.029, arrival + 0.005);
  if (p < arrival && moving) {
    return { ...route, defense };
  }
  if (fly) return airCatch(a, route, feet, p, defense.steps);

  const caught = p >= catchAt;
  const throwing = releaseAt !== undefined && p > catchAt;
  const exchange = releaseAt ? catchAt + (releaseAt - catchAt) * GATHER_SHARE : Infinity;
  const turn = releaseAt ? (returning ? easeBetween(gather, 0, 0.819) : gather) : 0;
  const delta = Math.atan2(Math.sin(direction - facing), Math.cos(direction - facing));
  if (grounder && throwing && finish < 1)
    defense.infieldGather = {
      plant: relative(plant, direction, { forward: -step }),
      sidearm: feet.sidearm,
      facing,
      turn: delta,
      gather,
      finish,
    };
  const heading = caught ? facing + delta * turn : route.heading;
  const squeeze = progress(p, catchAt, catchAt + GLOVE_CLOSE);
  const hands: HandTargets = { squeeze };
  if (motion === "catch") hands.guard = releaseAt ? 1 - easeBetween(p, catchAt, exchange) : 1;
  if (motion === "jump") hands.guard = 1;
  let action: PlayerMotion = motion;
  const reach = progress(p, arrival, catchAt);
  let phase = reach * 0.5;
  if (!caught && moving) {
    const holdStride = motion === "slide" || a.base;
    const blendEnd = motion === "dive" ? 0.61 : holdStride ? 0.85 : 0.49;
    defense.approach = {
      stride: route.motionProgress,
      weight: route.strideWeight ?? 1,
      blend: 1 - easeBetween(reach, motion === "dive" ? 0.28 : low ? 0.4 : 0, blendEnd),
    };
  }
  let glove = pocket;
  if (!caught) {
    if (a.run) glove = approachRoll(plant, pocket, facing, reach);
    else if (motion === "jump") {
      glove = interpolate(
        relative(plant, heading, { height: 1.29, forward: 0.395, left: sign * 0.36 }),
        carryPocket(pocket, plant, heading - facing),
        reach,
      );
    } else {
      // Start an infielder's scoop out in front of the leading leg.
      const open =
        defense.steps?.infield && !a.barehand
          ? relative(plant, heading, { height: 1.08, forward: 0.95, left: sign * 0.09 })
          : relative(plant, facing, { height: 1, forward: 0.23, left: sign * 0.32 });
      glove = interpolate(open, pocket, reach);
    }
  }
  if (a.base) {
    defense.bag = BASES[a.base];
    if (a.base === 1)
      defense.stretch = reach * (1 - progress(p, catchAt + GLOVE_CLOSE, catchAt + 0.085));
  }
  if (throwing) {
    // Keep the eyes on the ball through the take, then pick up the
    // receiver. Following our own cocked wrist would tip the chin skyward.
    const look = easeBetween(gather, 0.035, 0.54);
    const sightline = relative(position, heading + (1 - turn) * delta * 0.46, {
      height: 1.02 + 0.35 * look,
      forward: 3.2,
    });
    defense.track = interpolate(pocket, sightline, look);
    defense.sight = look;
    const rising = motion === "field" && p < exchange;
    const arm = progress(p, motion === "field" ? exchange : catchAt, releaseAt);
    action = rising ? "field" : "throw";
    // Keep the legs loaded through the exchange, even when there is
    // no room for the full step into a throw from the outfield.
    phase = rising
      ? 0.7 + (GATHER_POSE - 0.7) * progress(p, catchAt, exchange)
      : arm * 0.58 + 0.42 * finish;
    if (motion === "field" && !rising) defense.returnStep = step;
    const outfieldPhase = a.run && defense.returnStep !== undefined ? phase : undefined;
    if (outfieldPhase !== undefined) {
      // Lead with the elbow as the upper arm turns and the wrist lays back.
      hands.outfieldDrive =
        0.39 * easeBetween(phase, 0.22, 0.46) * (1 - easeBetween(phase, 0.52, 0.64));
    }
    if (a.run && gather < 1)
      defense.returnPivot = {
        center: relative(plant, direction, { forward: -step }),
        facing,
        turn: delta,
        gather,
      };
    const transfer = throwHands(a, feet, {
      p,
      heading,
      exchange,
      releaseAt,
      outfieldPhase,
    });
    glove = transfer.glove;
    hands.throwing = transfer.throwing;
    hands.layback =
      (a.flipSeconds ? 0 : feet.sidearm ? 0.48 : 0.87) *
      easeBetween(gather, 0.44, 0.64) *
      (1 - easeBetween(gather, 0.85, 1));
    hands.squeeze = squeeze * (1 - progress(p, exchange, releaseAt));
    if (finish && !a.flipSeconds && !a.barehand) {
      // Let the fingers extend as the ball rolls off the hand. A running
      // throw has a shorter follow-through than a throw off a planted foot.
      hands.flipOpen =
        easeBetween(finish, 0, returning ? 0.068 : 0.03) * (1 - 0.45 * easeBetween(finish, 0.3, 1));
    }
  } else if (motion === "slide") {
    if (caught) phase = 0.5 + 0.5 * progress(p, catchAt, catchAt + 0.25);
    glove = slideHands(a, hands, phase);
  } else if (caught) {
    // Allow a diving player time to absorb the landing and push up from
    // the grass while bringing the secured ball back toward the chest.
    const recover = progress(
      p,
      catchAt,
      catchAt + (motion === "dive" ? 0.28 : a.base === 1 ? 0.093 : 0.15),
    );
    phase = 0.5 + 0.5 * recover;
    glove = waypoint(recover, [
      [0, pocket],
      [
        motion === "field" ? 0.15 : 0.22,
        relative(pocket, facing, {
          height: motion === "field" ? pocket[1] + 0.04 : pocket[1] - 0.018,
          forward: -0.065,
        }),
      ],
      [1, relative(plant, facing, { height: 1.3, forward: 0.35, left: sign * 0.16 })],
    ]);
    if (a.run) {
      // With no relay, lift the pocket past the knees before drawing it in.
      const lift = 0.24 * easeBetween(recover, 0, 0.25) * (1 - easeBetween(recover, 0.5, 1));
      glove[0] += Math.sin(facing) * lift;
      glove[2] += Math.cos(facing) * lift;
    }
  }
  // The bare hand protects the pocket as the ball arrives. Hand off at
  // the exact same point used to start the relay, for either handedness.
  if (motion === "field" && !throwing) {
    // The common approach below adds the runner's remaining offset
    // to both hands. Author the targets at the plant exactly once.
    const ready = relative(plant, heading, {
      height: 1.04,
      forward: 0.396,
      left: -sign * (feet.backhand ? 0.36 : 0.29),
    });
    const cover = coverScoop(plant, heading, sign, pocket[1], feet.backhand);
    hands.throwing = interpolate(ready, cover, easeBetween(reach, 0, 0.9));
    if (caught) hands.throwing = interpolate(cover, ready, progress(p, catchAt, catchAt + 0.13));
  }
  if (motion === "catch" && !throwing) {
    const ready = relative(position, facing, { height: 0.97, forward: 0.24, left: -sign * 0.32 });
    const brace =
      a.base === 1
        ? relative(position, facing, { height: 0.86, forward: 0.485, left: -sign * 0.48 })
        : guardThrow(position, facing, sign, pocket);
    const tuck = relative(position, facing, { height: 1.19, forward: 0.36, left: -sign * 0.07 });
    const cradle = releaseAt
      ? 0
      : easeBetween(p - catchAt, GLOVE_CLOSE, a.base === 1 ? 0.093 : 0.15);
    hands.throwing = interpolate(interpolate(ready, brace, reach), tuck, cradle);
  }
  if (motion === "dive") {
    // Keep the free palm planted under the shoulder until the lead knee
    // clears the ground. Carry the secured ball in the other hand.
    const brace = relative(plant, facing, { height: 0.006, forward: 0.5, left: -sign * 0.32 });
    hands.brace = progress(phase, 0.35, 0.55) * (1 - progress(phase, 0.66, 0.78));
    hands.throwing = waypoint(phase, [
      [0, relative(plant, facing, { height: 0.93, forward: 0.2, left: -sign * 0.3 })],
      [0.2, relative(plant, facing, { height: 0.88, forward: 0.03, left: -sign * 0.44 })],
      [0.46, relative(plant, facing, { height: 0.23, forward: 0.42, left: -sign * 0.34 })],
      [0.56, brace],
      [0.66, brace],
      [0.75, relative(plant, facing, { height: 0.42, forward: 0.54, left: -sign * 0.31 })],
      [1, relative(plant, facing, { height: 0.88, forward: 0.24, left: -sign * 0.27 })],
    ]);
  }
  if (a.barehand) {
    // Take the ball in the throwing hand. Let the unused glove
    // counterbalance outside the knee as the shoulders dip to the turf.
    const dip = easeBetween(reach, 0.28, 0.94) * (1 - easeBetween(p, catchAt, exchange));
    hands.barehand = dip;
    // Receive with a spread hand, curl around the ball, then open again
    // through release. A tight fist would close through the ball.
    hands.flipOpen =
      easeBetween(reach, 0, 0.65) *
      (1 -
        0.275 * easeBetween(gather, 0, 0.16) +
        0.275 * easeBetween(finish, 0, 0.06) -
        0.45 * easeBetween(finish, 0.3, 1));
    const ready = relative(plant, heading, { height: 1.04, forward: 0.64, left: -sign * 0.17 });
    const away = relative(plant, heading, {
      height: 0.86 - 0.37 * dip,
      forward: 0.54 - 0.21 * dip,
      left: sign * (0.54 + 0.15 * dip),
    });
    if (p <= exchange) hands.throwing = caught ? glove : interpolate(ready, pocket, reach);
    const tuck = relative(plant, heading, { height: 1.12, forward: 0.29, left: sign * 0.36 });
    glove = interpolate(away, tuck, easeBetween(p, exchange, releaseAt!));
  }
  hands.glove = glove;
  if (motion === "field" && !a.barehand) {
    if (feet.backhand && p < exchange)
      hands.backhand = easeBetween(reach, 0.2, 0.91) * (1 - easeBetween(p, catchAt, exchange));
    if (a.run) {
      const lift = releaseAt ? exchange : catchAt + 0.075;
      // Open the knees while the final running stride is still blending
      // out. Waiting for the web to drop crowds a broad fielder's elbows.
      hands.scoop =
        easeBetween(reach, 0.32, 0.86) *
        (1 - easeBetween(p, catchAt + 0.4 * (lift - catchAt), lift));
    }
    hands.roll = Math.PI * clamp01((1.08 - glove[1]) / 0.72) - 0.72 * (hands.backhand ?? 0);
  }
  if (caught && (!releaseAt || p <= releaseAt))
    hands.holding = !a.barehand && p <= exchange ? "glove" : "throwing";
  // Move the hands with the torso on the approach and the run-through.
  if (!caught || through) {
    const dx = position[0] - plant[0],
      dz = position[2] - plant[2];
    hands.glove = [glove[0] + dx, glove[1], glove[2] + dz];
    if (hands.throwing && motion !== "catch") {
      hands.throwing = [hands.throwing[0] + dx, hands.throwing[1], hands.throwing[2] + dz];
    }
  }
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
  const actor = pose(player, {
    position,
    facing: relative(position, heading, { forward: 2 }),
    motion: action,
    motionProgress: phase,
    hands,
  });
  return { ...actor, defense };
}
