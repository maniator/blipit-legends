import { thrownPitch } from "@blipit/scene3d/renderer/zone/thrownPitch";
import type { Pacing } from "@blipit/scene3d/timeline/types";
import type { Clip } from "@feat/broadcast/director/Director";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";

import { closeLookOf } from "./closeLook";

/** Seconds of the pitch before it leaves the hand, how slowly it comes, and how long it stands. */
const PITCH = { before: 0.55, rate: 0.24 };
/** Seconds the ball stands at the zone while the announcers make up their minds. */
const HOLD = { realistic: 4, brisk: 3 };

/** Seconds after the call to leave for the replay: once it has been said. */
const LEAVES = { count: 1.6, out: 2.4 };

/** Seconds of the viewer's between the two times the announcers speak, and after the second. */
export interface Discussion {
  breakdown: number;
  verdict: number;
}

/**
 * The replay of a close pitch: slowly in from the hand, with its way drawn, until it stands at the
 * strike zone. Null when there is nothing to discuss, or no time for it at this pace.
 */
export const breakdownClip = (script: PlayScript, pacing: Pacing): Clip | null => {
  const look = closeLookOf(script.event);
  if (look?.level !== "breakdown" || (pacing !== "realistic" && pacing !== "brisk")) return null;
  // Quicker broadcasts keep the ones that ended an at-bat.
  if (pacing === "brisk" && !(script.event.kind === "pitch" && script.event.result)) return null;
  const pitch = thrownPitch(script);
  if (!pitch) return null;
  const from = Math.max(0, pitch.release - PITCH.before);
  return {
    script,
    from,
    to: pitch.cross,
    rate: PITCH.rate,
    look: "replay",
    shot: { kind: "plate_zone", subject: null },
    hold: HOLD[pacing],
    zone: true,
    talk: [
      { t: from, beat: "breakdown" },
      { t: pitch.cross, beat: "verdict" },
    ],
  };
};

/** When to cut from the live picture to the replay. The play itself goes on meanwhile. */
export const breakdownAt = ({ event, revealAt, duration }: PlayScript): number =>
  Math.min(
    duration,
    revealAt + (event.kind === "pitch" && event.result ? LEAVES.out : LEAVES.count),
  );

export const discussionTime = ({ from, to, rate, hold = 0 }: Clip): Discussion => ({
  breakdown: (to - from) / rate,
  verdict: hold,
});
