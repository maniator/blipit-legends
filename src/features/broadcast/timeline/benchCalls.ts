import { cosmeticFor } from "@blipit/scene3d/timeline/cosmetic";
import type { BenchLine } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import type { PlayEvent } from "@feat/gameplay/context/playEvents";

import { recordedPitchOf } from "./recordedPitch";

/**
 * What the home bench shouts to its own players, one line at most per play and never in most of
 * them. Each line needs a moment it fits, and nothing about how a play ends is said before it has.
 */

/** Nobody has something to say about every pitch. High flies come only a few times a game. */
const SPEAKS_UP = { hands: 0.7, others: 0.35 };
/** Seconds into a play, while the pitcher is getting ready. */
const SETTLED = 0.6;
/** Seconds after everybody has seen what happened. */
const REACTS = 0.5;
/** "Two hands!" follows the fielder's own shout, and has to be over by the catch. */
const HANDS = { after: 0.6, takes: 1.9 };

type LivePlay = Extract<PlayEvent, { kind: "pitch" | "steal" }>;
type Said = { t: number; line: BenchLine } | null;

const underAFly = ({ cues, ball }: PlayScript): Said => {
  const calls = cues.flatMap((cue) => (cue.kind === "player" ? [cue] : []));
  const [mine] = calls;
  if (mine?.call !== "mine" || calls.length > 1) return null;
  const flight = ball.find(({ kind, t0, t1 }) => kind === "flight" && t0 < mine.t && t1 > mine.t);
  const t = mine.t + HANDS.after;
  return flight && flight.t1 - t >= HANDS.takes ? { t, line: "hands" } : null;
};

/** Before the pitch or the steal, so it may only depend on what everybody can see by then. */
const beforehand = ({ before }: LivePlay): Said => {
  if (before.atBat === 0) return before.baseLayout[0] ? { t: SETTLED, line: "runner" } : null;
  return before.baseLayout.some(Boolean) ? { t: SETTLED, line: "go" } : null;
};

/** Once everybody has seen what the home hitter did. */
const afterwards = (event: LivePlay, revealAt: number): Said => {
  // Nobody has a cheerful word for a man who was just hit by the ball.
  if (event.kind !== "pitch" || recordedPitchOf(event)?.call === "hitBatter") return null;
  const { before, outcome, result } = event;
  const t = revealAt + REACTS;
  const full = before.balls === 3 && before.strikes === 2;
  if (full && (result === "strikeout" || result === "walk")) return { t, line: "battle" };
  if (outcome === "foul" && !result && before.strikes === 2) return { t, line: "stay" };
  return outcome === "ball" && before.strikes > 0 ? { t, line: "eye" } : null;
};

const benchCall = (script: PlayScript): Said => {
  const { event, duration, revealAt } = script;
  if (event.kind !== "pitch" && event.kind !== "steal") return null;
  const { gameInstanceId = "", atBat } = event.before;
  const speaksUp = (when: string, chance: number): boolean =>
    cosmeticFor(`bench:${when}:${gameInstanceId}:${event.seq}`).chance(chance);
  // Settled first and by itself: whether it is said must never hint at what is about to happen.
  const early = speaksUp("before", SPEAKS_UP.others) ? beforehand(event) : null;
  if (early) return early;
  if (atBat === 0) return speaksUp("fly", SPEAKS_UP.hands) ? underAFly(script) : null;
  const late = speaksUp("after", SPEAKS_UP.others) ? afterwards(event, revealAt) : null;
  return late && late.t < duration ? late : null;
};

/** The script, with what the bench has to say about it among its cues. */
export const withBenchCall = (script: PlayScript): PlayScript => {
  const said = benchCall(script);
  if (!said) return script;
  const cues = [...script.cues, { ...said, kind: "bench" as const }].sort((a, b) => a.t - b.t);
  return { ...script, cues };
};
