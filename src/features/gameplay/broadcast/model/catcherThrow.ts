import { ATTEMPT } from "./actionClock";
import { BASES, DEFENSE, headingTo, interpolate, waypoint } from "./field";
import { easeBetween } from "./pitchMotion";
import type { Vec3 } from "./types";

// Both return paths and the rest between pitches meet in the same squat.
// Keep the bare hand protected behind the leg until a transfer or a sign.
export function receivingSet(sign: number): { glove: Vec3; throwing: Vec3 } {
  return { glove: [0.14 * sign, 0.91, -1.06], throwing: [-0.285 * sign, 0.515, -1.26] };
}

// A short replacement step under the throwing hip frees the lead cleat
// to stride at the bag. The mitt, hand and outbound arc share the same
// exchange and release marks. All positions below are in field metres.
export function catcherThrow(p: number, base: number, sign: number, exchange: Vec3) {
  const { transfer, throw: toss } = ATTEMPT;
  const ready = receivingSet(sign);
  const home = DEFENSE.C;
  const angle = headingTo(home, BASES[base]);
  const set = easeBetween(p, 0.454, 0.56);
  const load = easeBetween(p, 0.451, 0.54);
  const push = easeBetween(p, 0.535, 0.63);
  const recover = easeBetween(p, 0.759, 0.947);
  const weight = load * (1 - recover);
  const turn = angle * set * (1 - recover);
  function at(left: number, y: number, forward: number): Vec3 {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    return [home[0] + left * sign * c + forward * s, y, home[2] + forward * c - left * sign * s];
  }
  const release = at(-0.235, 1.681, 0.917);
  const position = at(-0.053 * weight, 0, (0.108 * load + 0.325 * push) * (1 - recover));
  const facing: Vec3 = [position[0] + Math.sin(turn), 0, position[2] + Math.cos(turn)];
  // Replace the throwing-side cleat first. Each foot lands before
  // the other lifts, including the two steps back into the squat.
  const replace = easeBetween(p, 0.451, transfer) * (1 - easeBetween(p, 0.855, 0.947));
  const plant = easeBetween(p, transfer, 0.583) * (1 - easeBetween(p, 0.759, 0.855));
  const step = easeBetween(p, 0.64, 0.738);
  const lead = at(0.116, 0.112 * Math.sin(Math.PI * plant), 0.714);
  const trail = interpolate(at(-0.157, 0, 0.058), at(-0.19, 0, 0.421), step);
  trail[1] += 0.097 * Math.sin(Math.PI * step) + 0.065 * Math.sin(Math.PI * replace);
  const glove = waypoint(p, [
    [transfer, exchange],
    [0.548, at(0.279, 1.356, 0.57)],
    [toss, at(0.303, 1.193, 0.62)],
    [0.676, at(0.265, 1.015, 0.772)],
    [0.78, at(0.296, 0.95, 0.601)],
    [0.947, ready.glove],
  ]);
  const hand = waypoint(p, [
    [transfer, exchange],
    [0.532, at(-0.349, 1.315, 0.253)],
    [0.563, at(-0.447, 1.628, 0.024)],
    [0.583, at(-0.377, 1.726, 0.214)],
    [0.596, at(-0.301, 1.763, 0.537)],
    [toss, release],
    [0.637, at(0.072, 1.257, 1.025)],
    [0.688, at(0.11, 0.976, 0.84)],
    [0.764, at(-0.209, 0.927, 0.686)],
    [0.947, ready.throwing],
  ]);
  return {
    position,
    facing,
    glove,
    hand,
    release,
    feet: {
      load: weight,
      stride: plant,
      replace,
      angle,
      lead,
      trail,
      hip: 0.827 - 0.031 * push + 0.022 * step,
    },
  };
}