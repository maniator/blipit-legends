import type { BallPath, Launch } from "@blipit/engine";
import type { Vec3 } from "@blipit/scene3d/field/geometry";
import { BALL_RADIUS, GRAVITY } from "@blipit/scene3d/field/geometry";
import { handsNear } from "@blipit/scene3d/renderer/ballpark/stands";
import { flight, flightPosition } from "@blipit/scene3d/timeline/ballistics";
import type { BallSegment } from "@blipit/scene3d/timeline/types";
import type { RecordedPitch } from "@feat/gameplay/context/playEvents";

import { lateness, underneath } from "./recordedPitch";

export type FoulKind = "back" | "stands" | "chopper";
export interface FoulPlan {
  kind: FoulKind;
  /** Where it first comes down or is stopped, and how many seconds after the bat. */
  to: Vec3;
  hang: number;
  /** On from there along the ground, for one that stays on the field. */
  rolls?: { to: Vec3; seconds: number };
  /** All of its way, when the engine recorded that. */
  flies?: BallSegment[];
}

/** Degrees from center field past which a ball goes back over the plate and not up a line. */
const BACKWARD = 100;
/** Share of the way under the ball from which a foul nobody could catch went back over the plate. */
const NICKED = 0.35;
/** Degrees a ball turns toward the lines for each second the bat is early or late. */
const TURN = 4600;

/**
 * The way a foul left the bat. The engine tells it for a ball that somebody might have caught;
 * for any other it follows from where and when the bat came through.
 */
export const foulLaunch = (recorded: RecordedPitch, bats: "L" | "R"): Launch => {
  if (recorded.launch) return recorded.launch;
  const pull = bats === "R" ? -1 : 1;
  // Rolls foul up the near line.
  if (recorded.swing.swing === "bunt") return { speed: 10, angle: -20, spray: pull * 60 };
  const under = underneath(recorded);
  const turned = -pull * lateness(recorded) * TURN;
  const side = Math.sign(turned) || pull;
  // The engine tells every other way for a bat this far under it: this one went back.
  if (under > NICKED)
    return { speed: 30, angle: 30, spray: 180 - side * Math.min(25, Math.abs(turned) / 4) };
  if (under < -0.95)
    return { speed: 24, angle: -35, spray: side * Math.max(50, Math.min(80, Math.abs(turned))) };
  const spray = side * Math.max(49, Math.min(85, Math.abs(turned)));
  return { speed: 36, angle: 14 + under * 45, spray };
};

const toward = (spray: number, metres: number, height: number): Vec3 => {
  const angle = (spray * Math.PI) / 180;
  return [Math.sin(angle) * metres, height, -Math.cos(angle) * metres];
};

/** Share of a flight without air that is left, in metres and in seconds. */
const DRAG = { carry: 0.68, hang: 0.93 };
/** Metres above the ground that it leaves the bat. */
const OFF_BAT = 0.9;
/** The screen behind the plate: metres away, and high. */
const SCREEN = { away: 17, high: 11 };
/** Metres between two looks at where the ball has got to. */
const STEP = 0.5;
/** Seconds of its speed along the ground that a ball still rolls for after it lands. */
const ROLLS = 1.3;
/** Metres in front of the first row that a rolling ball is stopped by the wall. */
const WALL = 2;

/** Metres along the ground to the first seat that way; far away if there is none. */
const firstRow = (spray: number, from: number): number => {
  for (let metres = from; metres < 160; metres += STEP) {
    const [x, , z] = toward(spray, metres, 0);
    if (handsNear(x, z)) return metres;
  }
  return Infinity;
};

/** Follows a foul until the screen, somebody in the seats or the ground stops it. */
export const planFoul = ({ speed, angle, spray }: Launch): FoulPlan => {
  const [up, along] = [Math.sin, Math.cos].map((f) => speed * f((angle * Math.PI) / 180));
  const perSecond = Math.max(1, along * DRAG.carry);
  const falls = GRAVITY / DRAG.hang;
  const heightAt = (t: number): number => OFF_BAT + up * t - (falls * t * t) / 2;
  const back = Math.abs(spray) > BACKWARD;
  const lands = (up + Math.sqrt(up * up + 2 * falls * (OFF_BAT - BALL_RADIUS))) / falls;
  const carry = perSecond * lands;
  let passed: Vec3 | null = null;
  for (let metres = STEP; metres < carry; metres += STEP) {
    const hang = metres / perSecond;
    const height = heightAt(hang);
    if (back && metres >= SCREEN.away && metres < SCREEN.away + STEP && height < SCREEN.high)
      return { kind: "back", hang, to: toward(spray, SCREEN.away, height) };
    const [x, , z] = toward(spray, metres, 0);
    passed = handsNear(x, z) ?? passed;
    if (passed && height <= passed[1]) return { kind: "stands", hang, to: passed };
  }
  // Came down over the seats where nobody sits.
  if (passed) return { kind: "stands", hang: lands, to: passed };
  const wall = firstRow(spray, carry) - WALL;
  const stops = Math.max(carry, Math.min(wall, carry + along * ROLLS));
  const rolls = {
    to: toward(spray, stops, BALL_RADIUS),
    seconds: Math.max(0.4, (stops - carry) / Math.max(1, along * 0.6)),
  };
  const to = toward(spray, carry, BALL_RADIUS);
  return { kind: back ? "back" : "chopper", hang: lands, to, rolls };
};

/** Ticks of the engine in a second. */
const TICKS = 50;
/** Seconds in which a ball gets from where the bat met it onto the engine's way. */
const JOINS = 0.6;

const isFoul = ([x, , z]: Vec3): boolean => Math.abs(x) > -z;

/** The engine's own way of a foul, until the screen or somebody in the seats stops it. */
export const followFoul = (
  { points, lands }: BallPath,
  { t0, from }: { t0: number; from: Vec3 },
): FoulPlan => {
  const [, x0, height0, z0] = points[0];
  const placed = points.map(([tick, x, height, z]): { t: number; at: Vec3 } => {
    const left = Math.max(0, 1 - tick / TICKS / JOINS) ** 2;
    const at: Vec3 = [
      x + (from[0] - x0) * left,
      Math.max(BALL_RADIUS, height + (from[1] - height0) * left),
      z + (from[2] - z0) * left,
    ];
    return { t: t0 + tick / TICKS, at };
  });
  const flies: BallSegment[] = [];
  let over: Vec3 | null = null;
  for (let i = 1; i < placed.length; i++) {
    const [a, b] = [placed[i - 1], placed[i]];
    const airborne = Math.max(a.at[1], b.at[1]) > 2 * BALL_RADIUS;
    const leg: BallSegment = airborne
      ? flight(a.t, b.t, a.at, b.at)
      : { t0: a.t, t1: b.t, kind: "roll", from: a.at, to: b.at, keeps: 1 };
    if (leg.kind === "flight") {
      const metres = Math.hypot(b.at[0] - a.at[0], b.at[2] - a.at[2]);
      const looks = Math.max(1, Math.ceil(metres / STEP));
      for (let n = 1; n <= looks; n++) {
        const t = a.t + ((b.t - a.t) * n) / looks;
        const at = flightPosition(leg, t);
        const ends = (kind: FoulKind, to: Vec3): FoulPlan => {
          // Same speed up to there, straight into the hands.
          flies.push(flight(a.t, t, a.at, to));
          return { kind, to, hang: t - t0, flies };
        };
        if (at[2] >= SCREEN.away && at[1] < SCREEN.high && !over) return ends("back", at);
        const seat = handsNear(at[0], at[2]);
        if (seat && isFoul(seat)) over = seat;
        if (over && at[1] <= over[1]) return ends("stands", over);
      }
    }
    flies.push(leg);
  }
  const last = placed[placed.length - 1];
  const hang = lands / TICKS;
  const rolls = { to: last.at, seconds: last.t - t0 - hang };
  return { kind: "chopper", to: last.at, hang, rolls, flies };
};
