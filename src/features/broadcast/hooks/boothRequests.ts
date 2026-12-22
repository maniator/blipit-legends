import type { BoothRequest, CommentaryStyle } from "@feat/broadcast/booth/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";

/** The booth's run-down for one play: what to talk about, when, and how long there is. */
export const boothRequests = (
  script: PlayScript,
  { style, rate }: { style: CommentaryStyle; rate: number },
): BoothRequest[] => {
  const beats = script.cues.filter((c) => c.kind === "booth");
  return beats.map(({ t, beat }, i): BoothRequest => {
    const until = beats[i + 1]?.t ?? script.duration + 2;
    const { event, hit, revealAt, significance } = script;
    return {
      beat,
      event,
      presented: t < revealAt ? event.before : event.after,
      available: Math.max(0, until - t) / rate,
      style,
      significance,
      ...(hit && beat !== "windup" ? { ball: hit } : {}),
    };
  });
};
