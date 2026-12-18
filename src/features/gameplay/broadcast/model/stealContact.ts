import { fnv1a } from "@storage/hash";

import { BASES } from "./field";
import type { BroadcastPlay, Vec3 } from "./types";

/** A waist-high throw lets the receiver sink directly into the sweep. */
export function stealPocket(base: number): Vec3 {
  const [x, , z] = BASES[base];
  return [x, 1.06, z];
}

/** Use a separate preference per bag. No outcome, score, playback time
 * or simulation random draw can telegraph the ruling through the approach. */
export function slideStyle(id: string, destination: number) {
  const preferences = parseInt(fnv1a(id), 16);
  const shift = destination === 2 ? 0 : 8;
  return (preferences >>> shift) & 1 ? "headfirst" : "feet-first";
}

/** Tag pocket above the wrist or ankle in metres. A caught runner
 * stops short of the near edge of the bag in either orientation. */
export function stealContact(play: BroadcastPlay) {
  const bag = play.stealBase ?? 2;
  const runner = play.before.players.find((p) => p.role === "runner" && p.base === bag - 1);
  const style = slideStyle(runner?.id ?? "", bag);
  const caught = play.kind === "caught-stealing";
  return {
    style,
    height: style === "headfirst" ? (caught ? 0.193 : 0.261) : caught ? 0.2 : 0.296,
    reach: caught ? 0.36 : 0.06,
  } as const;
}
