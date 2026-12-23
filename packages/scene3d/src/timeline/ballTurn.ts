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
import type { BallSegment, PlayScript } from "./types";

/** How a ball is turned and how fast it spins, so that its seams show what it is doing. */
export interface BallTurn {
  turn: Quat;
  /** Radians a second, round `axis`. */
  spin: number;
  axis?: Vec3;
}

type Held = Extract<BallSegment, { kind: "held" }>;
type Flight = Extract<BallSegment, { kind: "flight" }>;

/** Halfway between two necks: thrown from here with backspin, four seams go round with each turn. */
const FOUR_SEAMS = 0.125;
/** The usual grip: fingertips across the seam, where a hand has its -y side toward the ball. */
const IN_FINGERS = alignFrame(
  seamPoint(FOUR_SEAMS),
  seamDirection(FOUR_SEAMS),
  [0, -1, 0],
  [1, 0, 0],
);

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
  const speed = forward ? Math.hypot(way[0], way[2]) / BALL_RADIUS : length(way) * SPIN_PER_METRE;
  return { axis: normalize(cross(way, up), [1, 0, 0]), speed: Math.min(FASTEST, speed) };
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
  if (!before || before.kind === "held") return multiply(now, IN_FINGERS);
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
