import { ATTEMPT, attemptTime } from "./actionClock";
import { BASES, DEFENSE, headingTo, interpolate, relative, throwArc, waypoint } from "./field";
import { easeBetween } from "./pitchMotion";
import type { Vec3 } from "./types";

// Both return paths and the rest between pitches meet in the same squat.
// Keep the bare hand protected behind the leg until a transfer or a sign.
export function receivingSet(sign: number): { glove: Vec3; throwing: Vec3 } {
  return { glove: [0.14 * sign, 0.91, -1.06], throwing: [-0.269 * sign, 0.551, -1.446] };
}

// A short replacement step under the throwing hip frees the lead cleat
// to stride at the bag. The mitt, hand and outbound arc share the same
// exchange and release marks. All positions below are in field metres.
export function catcherThrow(p: number, base: number, sign: number) {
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
  const at = (left: number, height: number, forward: number) =>
    relative(home, angle, { left: left * sign, height, forward });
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
  // Bring the ball up in front of the chest as the shoulders turn. Keep
  // the mitt outside the ribs on the way back down to the receiving set.
  const front = (left: number, height: number, forward: number) =>
    relative(position, turn, { left: left * sign, height, forward });
  const reset = ([x, y, z]: Vec3) => front(x * sign, y, z - home[2]);
  const exchange = front(-0.012, 1.144, 0.505);
  const glove = waypoint(p, [
    [ATTEMPT.receive, ready.glove],
    [0.45, [ready.glove[0], 0.902, -1.093]],
    [transfer, exchange],
    [0.548, front(0.276, 1.356, 0.48)],
    [toss, front(0.325, 1.193, 0.347)],
    [0.676, front(0.285, 1.015, 0.38)],
    [0.78, front(0.24, 0.993, 0.39)],
    [0.947, reset(ready.glove)],
  ]);
  const cock = at(-0.472, 1.64, 0.039);
  const cross = at(0.088, 1.109, 0.981);
  const loadAt = 0.568;
  const crossed = 0.639;
  // Match the wrist velocity in milliseconds across the release.
  // The flight and the drive use different sections of the attempt clock.
  const releaseMs = attemptTime("steal", toss);
  const ratio =
    (attemptTime("steal", crossed) - releaseMs) / (releaseMs - attemptTime("steal", loadAt));
  const tangent = (k: number) =>
    relative(release, angle, {
      left: sign * k * 0.06,
      height: release[1] - k * 0.081,
      forward: k * 0.4,
    });
  function throwingHand() {
    if (p < transfer)
      return waypoint(p, [
        [0.45, ready.throwing],
        [0.474, [-0.259 * sign, 0.873, -1.067]],
        [transfer, exchange],
      ]);
    if (p < loadAt)
      return throwArc((p - transfer) / (loadAt - transfer), [
        exchange,
        at(-0.492, 1.067, 0.517),
        at(-0.56, 1.59, 0.037),
        cock,
      ]);
    if (p < toss)
      return throwArc((p - loadAt) / (toss - loadAt), [
        cock,
        at(-0.412, 1.726, 0.043),
        tangent(-1),
        release,
      ]);
    if (p < crossed)
      return throwArc((p - toss) / (crossed - toss), [release, tangent(ratio), cross, cross]);
    return waypoint(p, [
      [crossed, cross],
      [0.713, at(-0.035, 0.942, 0.936)],
      [0.765, front(-0.297, 0.911, 0.34)],
      [0.857, front(-0.385, 0.86, 0.196)],
      [0.947, reset(ready.throwing)],
    ]);
  }
  return {
    position,
    facing,
    glove,
    hand: throwingHand(),
    release,
    feet: {
      // Keep the elbow forward of the shoulder while the hand crosses
      // the chest. With a trailing elbow the arm can flip at release.
      elbowLead:
        0.32 * easeBetween(p, 0.476, 0.501) * (1 - easeBetween(p, 0.504, 0.554)) +
        0.385 * easeBetween(p, 0.578, 0.626) * (1 - easeBetween(p, 0.673, 0.761)),
      follow: easeBetween(p, toss, 0.64) * (1 - easeBetween(p, 0.68, 0.75)),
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
