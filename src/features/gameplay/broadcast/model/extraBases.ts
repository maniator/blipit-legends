import { PITCH_CONTACT } from "./battery";
import type { PlayKind } from "./types";

// The ball reaches its target at scene phase .67. Only part of the time
// budget for a long run belongs to that flight. The rest belongs to the
// runners, the relay and the eventual cut back to the plate.
const LANDING = 0.67;
const flightShare: Partial<Record<PlayKind, number>> = {
  double: 0.264,
  triple: 0.218,
  "home-run": 0.235,
};
const standard = (LANDING - PITCH_CONTACT) / (1 - PITCH_CONTACT);

export function timeAfterContact(kind: PlayKind | undefined, phase: number) {
  const air = (kind && flightShare[kind]) ?? standard;
  return phase <= LANDING
    ? air * ((phase - PITCH_CONTACT) / (LANDING - PITCH_CONTACT))
    : air + (1 - air) * ((phase - LANDING) / (1 - LANDING));
}

export function phaseAfterContact(kind: PlayKind | undefined, time: number) {
  const air = (kind && flightShare[kind]) ?? standard;
  return time <= air
    ? PITCH_CONTACT + (LANDING - PITCH_CONTACT) * (time / air)
    : LANDING + (1 - LANDING) * ((time - air) / (1 - air));
}

/** Cover equal distances per second on either side of the landing frame.
 * Keep the existing start and arrival poses exact for tagging and replay. */
export function runningFraction(kind: PlayKind, phase: number, start: number, arrival: number) {
  if (!flightShare[kind]) return (phase - start) / (arrival - start);
  const began = timeAfterContact(kind, start);
  return (timeAfterContact(kind, phase) - began) / (timeAfterContact(kind, arrival) - began);
}

export function leaveBox(kind: PlayKind) {
  switch (kind) {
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
