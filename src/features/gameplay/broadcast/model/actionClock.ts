import { clamp01 } from "./field";
import type { BroadcastPlay } from "./types";

export const RELEASE = 0.16;
export const PITCH_CONTACT = 0.36;
export const FLIGHT_END = 0.67;
// First contact produces the glove sound. The fielder secures the
// catch as the web closes around the ball on the following frames.
export const GLOVE_CLOSE = 0.015;
/** Fraction of the catch-to-release window reserved for the transfer. */
export const GATHER_SHARE = 0.38;
export const RETURN_CATCH = 0.9;

type Kind = BroadcastPlay["kind"];
export const isAttempt = (kind?: Kind) => kind === "steal" || kind === "caught-stealing";

// Named phase markers are shared by the battery, runner, infielder, lens,
// audio and scoreboard. They describe choreography, never official telemetry.
// A steal is an independent event. Its delivery carries no pitch result.
export const ATTEMPT = {
  break: 0.12,
  release: 0.32,
  receive: 0.42,
  transfer: 0.5,
  throw: 0.61,
  touch: 0.78,
  // The throw to second arrives here. The infielder at third has an
  // earlier receipt and time to secure it before the same tag sweep.
  catch: 0.85,
  tag: 0.945,
} as const;

export const attemptCatch = (base: number) => (base === 3 ? 0.795 : ATTEMPT.catch);

type Marker = readonly [phase: number, time: number];
export type Curve = readonly Marker[];

/** Bidirectional, bounded piecewise linear clock. The same anchors
 * drive live elapsed time, accelerated playback, cuts and replay seeks. */
export function mapTime(curve: Curve, value: number, from: 0 | 1, start?: Marker, end?: Marker) {
  const to = 1 - from;
  let a = start ?? curve[0];
  for (let i = start ? 0 : 1; i < curve.length; i++) {
    const b = curve[i];
    if (value <= b[from])
      return a[to] + (b[to] - a[to]) * clamp01((value - a[from]) / (b[from] - a[from]));
    a = b;
  }
  return end
    ? a[to] + (end[to] - a[to]) * clamp01((value - a[from]) / (end[from] - a[from]))
    : a[to];
}

const attemptClock: Curve = [
  [0, 0],
  [ATTEMPT.break, 880],
  [ATTEMPT.release, 1980],
  [ATTEMPT.receive, 2430],
  [ATTEMPT.transfer, 2760],
  [ATTEMPT.throw, 3160],
  [ATTEMPT.catch, 4350],
  [ATTEMPT.tag, 4660],
];
// Preserve a full recovery beat after the ruling, including an inning-ending out.
const safe: Marker = [1, 5850];
const out: Marker = [1, 6175];
const finish = (kind: Kind) => (kind === "steal" ? safe : out);
export const attemptDuration = (kind: Kind) => finish(kind)[1];
export const attemptTime = (kind: Kind, phase: number) =>
  mapTime(attemptClock, phase, 0, undefined, finish(kind));
export const attemptPhase = (kind: Kind, ms: number) =>
  mapTime(attemptClock, ms, 1, undefined, finish(kind));

/** Reuse the regular pitching rig's phase space without moving the
 * runner's start, catcher pickup, or the independent ruling clock. */
const delivery: Curve = [
  [0, 0],
  [ATTEMPT.break, 0],
  [ATTEMPT.release, RELEASE],
  [ATTEMPT.receive, PITCH_CONTACT],
  [ATTEMPT.throw, 0.52],
  [1, 1],
];
export function deliveryPhase(play: BroadcastPlay, p: number) {
  return isAttempt(play.kind) ? mapTime(delivery, p, 0) : p;
}
