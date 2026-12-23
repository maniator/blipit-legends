import { contactOf } from "@blipit/scene3d/timeline/contact";
import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";
import type { ActorRole, Pacing, Shot } from "@blipit/scene3d/timeline/types";
import { breakdownClip } from "@feat/broadcast/closePitch/breakdown";
import { isSlide } from "@feat/broadcast/timeline/baserunning";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";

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

type Span = readonly [from: number, to: number];

const clip = (
  script: PlayScript,
  [from, to]: Span,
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

/** The live picture of a play at a base that came from high up, across the field. */
const fromAbove = ({ shots }: PlayScript, [from, to]: Span): Shot | undefined =>
  shots.find(({ kind, t }, i) => {
    const until = shots[i + 1]?.t ?? Infinity;
    return kind === "infield_high" && t < to && until > from;
  });

/** Arriving at the bag, or being beaten to it: from above, or from lower if live was above. */
const atTheBag = (
  script: PlayScript,
  subject: ActorRole,
  span: Span = [script.revealAt - 1.5, script.revealAt + 0.5],
): Clip =>
  clip(script, span, {
    rate: 0.45,
    shot: { kind: fromAbove(script, span) ? "runner" : "infield_high", subject },
  });

/** Whoever slid last, whom the last call was about. */
const lastToSlide = ({ actors }: PlayScript): { role: ActorRole; t0: number } | undefined =>
  actors
    .flatMap(({ role, segments }) =>
      segments.filter(({ motion }) => isSlide(motion)).map(({ t0 }) => ({ role, t0 })),
    )
    .sort((a, b) => b.t0 - a.t0)[0];

const slides = ({ actors }: PlayScript, who: ActorRole): boolean =>
  actors.some(
    ({ role, segments }) => role === who && segments.some(({ motion }) => isSlide(motion)),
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
  if (contact === Infinity) return [];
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
  if (event.outs > 0) {
    const usual: Span = [revealAt - 2.6, revealAt + 0.4];
    const above = fromAbove(script, usual);
    const slider = above && lastToSlide(script);
    // The result may come well after the slide, once the throw to another base is over.
    if (slider) return [atTheBag(script, slider.role, [slider.t0 - 0.6, slider.t0 + 1.4])];
    if (above?.subject && above.subject !== "ball") return [atTheBag(script, above.subject)];
    // A catch out there is seen again from the other corner, with room round the ball.
    const deep = script.shots.some(({ kind }) => kind === "outfield_high");
    return [
      clip(script, usual, {
        rate: 0.55,
        shot: { kind: deep ? "outfield_high" : "infield_high", subject: "ball" },
      }),
    ];
  }
  return [swing(script, contact)];
};

/** A close pitch as it will be shown again, if it will. The announcers prepare for it. */
export const breakdownFor = (
  script: PlayScript,
  { pacing, enabled }: Pick<ReplayOptions, "pacing" | "enabled">,
): Clip | null => (enabled ? breakdownClip(script, pacing) : null);

/** The same, now that it is time to cut to it. A manager's decision comes first. */
export const breakdownNow = (script: PlayScript, options: ReplayOptions): Clip[] | null => {
  const breakdown = options.deciding ? null : breakdownFor(script, options);
  return breakdown && [breakdown];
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
