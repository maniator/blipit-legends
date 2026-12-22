import { cosmeticFor } from "@feat/broadcast/timeline/cosmetic";
import type { ActorRole, Pacing, PlayScript, Shot } from "@feat/broadcast/timeline/types";

import type { Clip } from "./Director";

/**
 * Which plays a telecast shows again by itself, and from where. A replay adds something the live
 * picture could not show: the swing from the side, the tag from up close. So every clip has a
 * camera that was not on the air.
 */

/** How big a play has to be. Faster broadcasts keep only the biggest. */
const WORTH_IT: Partial<Record<Pacing, number>> = { realistic: 0.4, brisk: 0.6 };
/** Share of ordinary strikeouts seen again. */
const STRIKEOUTS = 0.45;

const SWING = { before: 0.75, after: 0.75, rate: 0.35 };
const BATTER: Omit<Shot, "t"> = { kind: "batter_close", subject: "batter", size: "full" };

export interface ReplayOptions {
  pacing: Pacing;
  /** The viewer wants replays. */
  enabled: boolean;
  /** A manager decision waits for an answer. */
  deciding: boolean;
}

const contactOf = ({ cues }: PlayScript): number | null =>
  cues.find((cue) => cue.kind === "sound" && cue.sound.startsWith("bat_"))?.t ?? null;

const clip = (
  script: PlayScript,
  [from, to]: readonly [from: number, to: number],
  { rate, shot }: { rate: number; shot: Omit<Shot, "t"> },
): Clip => ({
  script,
  from: Math.max(0, from),
  to: Math.min(script.duration, to),
  rate,
  look: "replay",
  shot,
});

const swing = (script: PlayScript, contact: number): Clip =>
  clip(script, [contact - SWING.before, contact + SWING.after], { rate: SWING.rate, shot: BATTER });

/** Arriving at the bag, or being beaten to it: seen from above, where live it was at eye level. */
const atTheBag = (script: PlayScript, subject: ActorRole): Clip =>
  clip(script, [script.revealAt - 1.5, script.revealAt + 0.5], {
    rate: 0.45,
    shot: { kind: "infield_high", subject },
  });

const slides = ({ actors }: PlayScript, who: ActorRole): boolean =>
  actors.some(
    ({ role, segments }) =>
      role === who &&
      segments.some(({ motion }) => motion === "slide_feet" || motion === "slide_head"),
  );

const clipsOf = (script: PlayScript): Clip[] => {
  const { event, revealAt } = script;
  if (event.kind === "steal") {
    const thief = event.moves.find(({ from, to }) => to !== from);
    return typeof thief?.from === "number"
      ? [atTheBag(script, `runner_${thief.from + 1}` as ActorRole)]
      : [];
  }
  if (event.kind !== "pitch") return [];
  const contact = contactOf(script);
  if (event.result === "strikeout")
    return [
      clip(script, [revealAt - 1.5, revealAt], {
        rate: 0.4,
        shot: BATTER,
      }),
    ];
  if (contact === null) return [];
  if (event.result === "homerun")
    return [
      swing(script, contact),
      clip(script, [contact + 0.4, revealAt + 0.3], {
        rate: 0.9,
        shot: { kind: "outfield_high", subject: "ball" },
      }),
    ];
  if (event.result === "double" || event.result === "triple")
    // Strolling into the base is nothing to see twice.
    return slides(script, "batter")
      ? [swing(script, contact), atTheBag(script, "batter")]
      : [swing(script, contact)];
  if (event.outs > 0)
    return [
      clip(script, [revealAt - 2.6, revealAt + 0.4], {
        rate: 0.55,
        shot: { kind: "infield_high", subject: "ball" },
      }),
    ];
  return [swing(script, contact)];
};

/** The clips to show now that a play is over, or null to go straight on. */
export const replaysFor = (
  script: PlayScript,
  { pacing, enabled, deciding }: ReplayOptions,
): Clip[] | null => {
  const { event, significance } = script;
  const least = WORTH_IT[pacing];
  if (!enabled || deciding || least === undefined) return null;
  // The end of the game has its own ceremony.
  if (event.kind !== "steal" && (event.kind !== "pitch" || !event.result)) return null;
  if (event.endsGame) return null;
  const struckOut = event.kind === "pitch" && event.result === "strikeout";
  const again = struckOut && cosmeticFor(`replay:${event.seq}`).chance(STRIKEOUTS);
  if (significance < least && !(again && pacing === "realistic")) return null;
  const clips = clipsOf(script);
  return clips.length ? clips : null;
};
