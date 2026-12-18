import { PITCH_CONTACT, RETURN_CATCH } from "./battery";
import { clamp01 } from "./field";
import type { BroadcastPlay, PlayKind } from "./types";

type Timing = Pick<BroadcastPlay, "kind"> &
  Partial<Pick<BroadcastPlay, "contact" | "forceBase" | "intentionalWalk">>;

// Each pair links an existing scene phase with its share of the elapsed
// time since contact. Replay and live playback invert the same table.
type Curve = readonly (readonly [phase: number, time: number])[];
const landing = (flight: number): Curve => [[0.67, flight]];
const extraBases: Partial<Record<PlayKind, Curve>> = {
  double: landing(0.264),
  triple: landing(0.218),
  "home-run": landing(0.235),
};
// At Realistic pace a liner stays up ~2.2s, a fly ~3.4s, a deep drive
// ~4.9s. The rise in metres follows gravity × seconds² / 8. Bound
// defender travel before the reach and leave time for a runner to tag.
const liner = { durationScale: 1.15, curve: landing(0.37), range: 14, rise: 5.9 };
const fly = { durationScale: 1.31, curve: landing(0.485), range: 19.5, rise: 14 };
const deep = { durationScale: 1.56, curve: landing(0.57), range: 33.5, rise: 29 };
export const flyoutTiming = (contact: Timing["contact"]) =>
  contact === "deep" ? deep : contact === "line" ? liner : fly;

// Keep a normal catcher's return throw and use the remaining time for
// the batter's jog. An intentional walk skips the delivery entirely.
const walk: Curve = [
  [RETURN_CATCH, 0.305],
  [0.98, 0.98],
];
// Preserve the force at its original time. A throw from third to first
// needs about 1.1 seconds, in addition to the gather and transfer.
const acrossDiamond: Curve = [
  [0.69, 0.42],
  [0.745, 0.505],
  [0.82, (0.82 - PITCH_CONTACT) / (1 - PITCH_CONTACT)],
];

function curveFor(play?: Timing): Curve | undefined {
  if (!play) return;
  if (play.kind === "flyout") return flyoutTiming(play.contact).curve;
  if (play.kind === "walk" && !play.intentionalWalk) return walk;
  if (
    (play.kind === "groundout" || play.kind === "fielder-choice") &&
    (play.forceBase === 1 || play.forceBase === 3)
  )
    return acrossDiamond;
  return extraBases[play.kind];
}

const start = [PITCH_CONTACT, 0] as const;
const end = [1, 1] as const;
function convert(curve: Curve | undefined, value: number, from: 0 | 1) {
  const to = 1 - from;
  let a: readonly [number, number] = start;
  for (const b of curve ?? []) {
    if (value <= b[from])
      return a[to] + (b[to] - a[to]) * ((value - a[from]) / (b[from] - a[from]));
    a = b;
  }
  return a[to] + (end[to] - a[to]) * ((value - a[from]) / (end[from] - a[from]));
}

export const timeAfterContact = (play: Timing | undefined, phase: number) =>
  convert(curveFor(play), phase, 0);
export const phaseAfterContact = (play: Timing | undefined, time: number) =>
  convert(curveFor(play), time, 1);

/** Cover equal distances per second even when the ball lands or changes hands. */
export function travelFraction(play: Timing, phase: number, departure: number, arrival: number) {
  const curve = curveFor(play);
  if (!curve) return clamp01((phase - departure) / (arrival - departure));
  const began = convert(curve, departure, 0);
  return clamp01((convert(curve, phase, 0) - began) / (convert(curve, arrival, 0) - began));
}

export function leaveBox(kind: PlayKind) {
  switch (kind) {
    case "flyout":
    case "double":
      return 0.43;
    case "triple":
      return 0.415;
    case "home-run":
      return 0.403;
    default:
      return 0.48;
  }
}
