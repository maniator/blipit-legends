import { fnv1a } from "@storage/hash";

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
