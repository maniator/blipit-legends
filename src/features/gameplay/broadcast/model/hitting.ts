import { fnv1a } from "@storage/hash";

import { PITCH_CONTACT, RELEASE } from "./actionClock";
import type { BroadcastPlay, Vec3 } from "./types";

export const CONTACT: Vec3 = [0, 1.04, 0.22];

/** The event has pitch type, but no measured plate crossing. Pick a visual
 * lane from the pre-pitch matchup. Never use the result or advance game RNG.
 * An inside pitch is met further out in front, an away pitch travels deeper. */
export function hittingPlan({ before, pitchType }: BroadcastPlay) {
  const hitter = before.players.find((player) => player.role === "batter");
  const key = [before.gameId, before.pitchKey, before.atBat, hitter?.id, pitchType].join("/");
  const bits = Number.parseInt(fnv1a(key), 16);
  const inside = ((bits & 1023) / 1023 - 0.5) * 0.324;
  const belt = pitchType === "fastball" ? 1.064 : pitchType === "curveball" ? 0.906 : 0.983;
  const location: Vec3 = [
    hitter?.handedness === "L" ? -inside : inside,
    belt + (((bits >>> 10) & 1023) / 1023 - 0.5) * 0.252,
    CONTACT[2] + inside * 0.51,
  ];
  // A hitter can take a full cut and ground out or shorten up and go deep.
  const approach = before.strikes === 2 ? "protect" : (bits >>> 20) % 3 === 0 ? "drive" : "contact";
  return { location, approach } as const;
}

const drag = 0.045;
export const flightFraction = (u: number) => u + drag * u * (1 - u);

/** On a miss the pitch crosses the swing plane before the mitt closes.
 * Extend the same curved flight through that lane, including its break.
 * Solve u + drag*u*(1-u) = t for the corresponding swing instant. */
export function throughPlate(release: Vec3, lane: Vec3, bend: number, lift: number) {
  const pocketZ = -0.97;
  const t = (release[2] - lane[2]) / (release[2] - pocketZ);
  const u = (2 * t) / (1 + drag + Math.sqrt((1 + drag) ** 2 - 4 * drag * t));
  const atPocket = (i: 0 | 1, height: number) =>
    release[i] + (lane[i] - release[i]) / t - 4 * height * (1 - t);
  const pocket: Vec3 = [atPocket(0, bend), atPocket(1, lift), pocketZ];
  return { pocket, crossing: RELEASE + u * (PITCH_CONTACT - RELEASE) };
}
