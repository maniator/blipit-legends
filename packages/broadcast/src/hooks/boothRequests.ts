import type { BoothBeat } from "@blipit/scene3d/timeline/types";

import type { BoothRequest, CommentaryStyle } from "../booth/types";
import { discussionTime } from "../closePitch/breakdown";
import { closeLookOf } from "../closePitch/closeLook";
import type { Clip } from "../director/Director";
import type { PlayScript } from "../timeline/playScript";

interface Broadcast {
  style: CommentaryStyle;
  rate: number;
  /** The close pitch as it will be shown again, if it will. */
  breakdown?: Clip | null;
}

const OUTS = new Set<BoothBeat>(["first_out", "second_out"]);

/** The booth's run-down for one play: what to talk about, when, and how long there is. */
export const boothRequests = (
  script: PlayScript,
  { style, rate, breakdown = null }: Broadcast,
): BoothRequest[] => {
  const beats = script.cues.filter((c) => c.kind === "booth");
  const { event, hit, revealAt, significance } = script;
  const close = closeLookOf(event);
  const known = { event, style, significance, ...(close ? { close } : {}) };
  const live = beats.map(({ t, beat }, i): BoothRequest => {
    // How long he talks as the ball is hit must not tell that somebody will be out.
    const next = beats.slice(i + 1).find((later) => beat !== "contact" || !OUTS.has(later.beat));
    const until = next?.t ?? script.duration + 2;
    const isPublic = t >= revealAt;
    return {
      ...(isPublic ? known : { event, style, significance }),
      beat,
      presented: isPublic ? event.after : event.before,
      available: Math.max(0, until - t) / rate,
      // How the out was made is not known before it is.
      ...(hit && beat !== "windup"
        ? { ball: t < revealAt && beat !== "caught" ? { ...hit, great: null } : hit }
        : {}),
      ...(isPublic && breakdown ? { shownAgain: true } : {}),
    };
  });
  if (!breakdown) return live;
  const time = discussionTime(breakdown);
  return [
    ...live,
    ...(["breakdown", "verdict"] as const).map(
      (beat): BoothRequest => ({
        ...known,
        beat,
        presented: event.after,
        available: time[beat],
        shownAgain: true,
      }),
    ),
  ];
};
