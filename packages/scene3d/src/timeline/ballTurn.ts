import type { Vec3 } from "../field/geometry";
import { BALL_RADIUS, GRAVITY } from "../field/geometry";
import { groundHeight } from "../field/ground";
import { seamDirection, seamPoint } from "../field/seam";
import type { Quat } from "../motion/types";
import {
  addScaled,
  alignFrame,
  axisAngle,
  conjugate,
  cross,
  IDENTITY,
  length,
  multiply,
  normalize,
  slerp,
  smooth,
} from "../motion/vec";
import { flightVelocity, rolled } from "./ballistics";
import { HAND_CHANGE, handTurn } from "./sampling";
import type { BallSegment, PitchGrip, PlayScript } from "./types";

/** How a ball is turned and how fast it spins, so that its seams show what it is doing. */
export interface BallTurn {
  turn: Quat;
  /** Radians a second, round `axis`. */
  spin: number;
  axis?: Vec3;
}

type Held = Extract<BallSegment, { kind: "held" }>;
type Flight = Extract<BallSegment, { kind: "flight" }>;

/**
 * What part of the seam lies where in the right hand: `at` along the seam (0 to 1, all round), its
 * place on the ball seen from the middle, and which way it runs there. In those directions y is out
 * of the palm, z to the fingertips and x to the little finger.
 */
const SEAMS: Record<PitchGrip, { at: number; lies: Vec3; runs: Vec3 }> = {
  // Halfway between two necks, across the fingertips: with backspin, four seams come round each turn.
  fastball: { at: 0.125, lies: [0, -0.35, 0.94], runs: [1, 0, 0] },
  // Along both fingers, where the two strands come closest.
  sinker: { at: 0, lies: [-0.36, -0.66, 0.66], runs: [0, 0.71, 0.71] },
  // A fastball's, turned a little under the fingertips.
  cutter: { at: 0.125, lies: [0.1, -0.3, 0.95], runs: [0.94, 0.2, -0.05] },
  // Off to the outside, with the middle finger along the end of the horseshoe.
  slider: { at: 0.125, lies: [0.15, 0.1, 0.98], runs: [0.94, 0.3, -0.2] },
  // A long stretch of seam between the two fingers.
  curveball: { at: 0.125, lies: [0.03, -0.75, 0.66], runs: [0, 0.66, 0.75] },
  // The horseshoe opens round the circle of thumb and first finger.
  changeup: { at: 0.125, lies: [-0.45, -0.45, 0.77], runs: [0, 0.86, 0.5] },
  // Between two fingers spread wide, along the seams of a sinker but outside them.
  splitter: { at: 0, lies: [-0.36, -0.66, 0.66], runs: [0, 0.71, 0.71] },
};

const mirrored = ([x, y, z]: Vec3): Vec3 => [-x, y, z];
const opposite = ([x, y, z]: Vec3): Vec3 => [-x, -y, -z];

const inFingers = ({ at, lies, runs }: (typeof SEAMS)[PitchGrip], left: boolean): Quat =>
  left
    ? // The seam is its own mirror image, run through the other way.
      alignFrame(seamPoint(-at), opposite(seamDirection(-at)), mirrored(lies), mirrored(runs))
    : alignFrame(seamPoint(at), seamDirection(at), lies, runs);

const IN_FINGERS = new Map(
  (Object.keys(SEAMS) as PitchGrip[]).map((grip) => [
    grip,
    { L: inFingers(SEAMS[grip], true), R: inFingers(SEAMS[grip], false) },
  ]),
);
const gripped = (grip: PitchGrip = "fastball", throws: "L" | "R"): Quat =>
  IN_FINGERS.get(grip)![throws];

/** A 95 mph fastball turns about 2,300 times a minute, and slower throws turn less. */
const SPIN_PER_METRE = 5.7;
const FASTEST = 2 * Math.PI * 45;
/** Acceleration, m/s², too small to say anything about the spin. */
const HARDLY = 0.1;
/** Lower than this, metres above the ground, a flight touches it there. */
const ON_GROUND = 0.12;

const touchesGround = ([x, y, z]: Vec3): boolean =>
  y - BALL_RADIUS - groundHeight(x, z) < ON_GROUND;

/** Axis and speed of a flight's spin. Whatever bends its path is what the spin does to it. */
const spinOf = (seg: Flight): { axis: Vec3; speed: number } => {
  const way = flightVelocity(seg, seg.t0);
  const lift: Vec3 = [seg.accel[0], seg.accel[1] + GRAVITY, seg.accel[2]];
  const bends = length(lift) > HARDLY;
  // Hit into the ground or hopping along it, a ball turns forward. Thrown or in the air, backward.
  const forward = !bends && (touchesGround(seg.from) || (touchesGround(seg.to) && way[1] < 0));
  const up: Vec3 = bends ? lift : [0, forward ? -1 : 1, 0];
  const across = normalize(cross(way, up), [1, 0, 0]);
  if (seg.spin) {
    const { rate, along } = seg.spin;
    const ahead = normalize(way);
    const aside = Math.sqrt(1 - along * along);
    const axis = [0, 1, 2].map((i) => across[i] * aside + ahead[i] * along) as unknown as Vec3;
    return { axis, speed: 2 * Math.PI * rate };
  }
  const speed = forward ? Math.hypot(way[0], way[2]) / BALL_RADIUS : length(way) * SPIN_PER_METRE;
  return { axis: across, speed: Math.min(FASTEST, speed) };
};

/** How each stretch of the ball's way begins; kept, because every one depends on the one before. */
const beginnings = new WeakMap<BallSegment, Quat>();

/** Turned with the hand that holds it: gripped the usual way, or as it came if it was caught. */
const heldTurn = (script: PlayScript, ball: BallSegment[], i: number, t: number): Quat => {
  const seg = ball[i] as Held;
  const holder = script.actors.find(({ role }) => role === seg.by);
  if (!holder) return IDENTITY;
  const now = handTurn(holder, t, seg.hand);
  const before = ball[i - 1];
  if (!before || before.kind === "held") return multiply(now, gripped(seg.grip, holder.throws));
  let begins = beginnings.get(seg);
  if (!begins) {
    begins = multiply(
      conjugate(handTurn(holder, seg.t0, seg.hand)),
      turnIn(script, ball, i - 1, seg.t0).turn,
    );
    beginnings.set(seg, begins);
  }
  return multiply(now, begins);
};

/** How the ball was turned when a stretch on its own began. */
const startOf = (script: PlayScript, ball: BallSegment[], i: number): Quat => {
  if (i === 0) return IDENTITY;
  let begins = beginnings.get(ball[i]);
  if (!begins) {
    begins = turnIn(script, ball, i - 1, ball[i].t0).turn;
    beginnings.set(ball[i], begins);
  }
  return begins;
};

const turnIn = (script: PlayScript, ball: BallSegment[], i: number, t: number): BallTurn => {
  const seg = ball[i];
  if (seg.kind === "held") {
    const now = heldTurn(script, ball, i, t);
    const before = ball[i - 1];
    const passing = before?.kind === "held" && before.by === seg.by && t - seg.t0 < HAND_CHANGE;
    if (!passing) return { turn: now, spin: 0 };
    const k = smooth((t - seg.t0) / HAND_CHANGE);
    return { turn: slerp(heldTurn(script, ball, i - 1, t), now, k), spin: 0 };
  }
  const begins = startOf(script, ball, i);
  if (seg.kind === "dead") return { turn: begins, spin: 0 };
  const since = Math.min(seg.t1, t) - seg.t0;
  if (seg.kind === "flight") {
    const { axis, speed } = spinOf(seg);
    return { turn: multiply(axisAngle(axis, speed * since), begins), spin: speed, axis };
  }
  const way = addScaled(seg.to, seg.from, -1);
  const long = Math.hypot(way[0], way[2]);
  const seconds = Math.max(1e-6, seg.t1 - seg.t0);
  const { keeps = 0 } = seg;
  const k = Math.max(0, since) / seconds;
  const axis = normalize(cross([0, 1, 0], way), [1, 0, 0]);
  const turned = (long * rolled(keeps, k)) / BALL_RADIUS;
  // Its speed, just as `sampleBall` moves it.
  const pace = (2 * long * (1 - (1 - keeps) * k)) / (1 + keeps) / seconds;
  return {
    turn: multiply(axisAngle(axis, turned), begins),
    spin: Math.min(FASTEST, pace / BALL_RADIUS),
    axis,
  };
};

/** How the game ball or a spare is turned at a moment. Its place is `sampleBall`'s. */
export const sampleBallTurn = (script: PlayScript, ball: BallSegment[], t: number): BallTurn => {
  let i = 0;
  while (i < ball.length - 1 && ball[i + 1].t0 <= t) i++;
  return ball[i] ? turnIn(script, ball, i, t) : { turn: IDENTITY, spin: 0 };
};
