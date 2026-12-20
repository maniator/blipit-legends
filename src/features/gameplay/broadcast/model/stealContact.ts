import { fnv1a } from "@storage/hash";

import { appearanceForId } from "./appearance";
import { BASES } from "./field";
import type { BroadcastPlay, BroadcastPlayer, Vec3 } from "./types";

/** A waist-high throw lets the receiver sink directly into the sweep. */
export function stealPocket(base: number): Vec3 {
  const [x, , z] = BASES[base];
  return [x, 1.06, z];
}

/** Use a separate preference per bag. No outcome, score, playback time
 * or simulation random draw can telegraph the ruling through the approach. */
function approach(id: string, destination: number) {
  const preferences = parseInt(fnv1a(id), 16);
  const lane = (preferences >>> (destination === 2 ? 0 : 8)) & 7;
  // Retain the existing head/feet preference bit. One in four feet-first
  // approaches now loops outside the tag before drawing the heel back in.
  return { style: lane & 1 ? "headfirst" : "feet-first", hook: lane === 0 } as const;
}

export function slideStyle(id: string, destination: number) {
  return approach(id, destination).style;
}

/** Tag pocket above the wrist or ankle in metres. A caught runner
 * stops short of the near edge of the bag in either orientation. */
export function stealContact(play: BroadcastPlay) {
  const bag = play.stealBase ?? 2;
  const runner = play.before.players.find((p) => p.role === "runner" && p.base === bag - 1);
  const { style, hook } = approach(runner?.id ?? "", bag);
  const caught = play.kind === "caught-stealing";
  return {
    runner,
    style,
    hook,
    height: style === "headfirst" ? (caught ? 0.207 : 0.292) : caught ? 0.171 : 0.267,
    reach: caught ? 0.36 : 0.06,
  } as const;
}

/** Offset the held ball to touch with the leather at the outer edge.
 * Runner handedness mirrors the bent leg and the planted wrist. The
 * receiver's throwing side also changes which edge of the web arrives. */
export function tagPocket(play: BroadcastPlay, receiver: BroadcastPlayer): Vec3 {
  const { style, hook, runner, height, reach } = stealContact(play);
  const base = play.stealBase ?? 2;
  const [x, , z] = BASES[base];
  const side = base === 2 ? -1 : 1;
  const safe = play.kind === "steal";
  const mirror = runner?.handedness === "L";
  const reverse = receiver.handedness === "L";
  let edge = 0;
  let down = reach;
  let pocket = height;
  if (style === "headfirst") {
    // Scale the depth of leather below the web with the fielder. Keep
    // the tag over the fingers if the palm has fallen short.
    const build = appearanceForId(receiver.id);
    const tilt = safe ? (mirror ? -0.003 : 0.003) : mirror === reverse ? 0.009 : 0.001;
    pocket += 0.12 * (build.height - 1.02) + tilt;
    if (!safe) down += 0.02;
  } else if (safe) {
    // A wider shin moves the contact patch out past the ankle.
    const width = appearanceForId(
      runner?.anonymousRunner ? "broadcast:anonymous-runner" : (runner?.id ?? ""),
    ).width;
    edge = 0.131 + (mirror ? 0.011 : 0) + 0.04 * (width - 0.96);
  } else {
    // In the hook the folded knee stays clear. Meet the curved outer
    // edge of the cleat instead of the shin.
    edge = hook ? 0.124 : 0.121;
    if (hook) {
      if (mirror && reverse) edge -= 0.019;
    } else {
      if (mirror) edge += 0.006;
      if (reverse) edge -= 0.006;
    }
  }
  return [x + (side * edge - down) / Math.SQRT2, pocket, z + (side * down + edge) / Math.SQRT2];
}
