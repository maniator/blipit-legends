import { cosmeticFor } from "./cosmetic";
import type { BenchLine, PlayScript } from "./types";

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

type Said = { t: number; line: BenchLine } | null;

const underAFly = ({ cues, ball }: PlayScript): Said => {
  const calls = cues.flatMap((cue) => (cue.kind === "player" ? [cue] : []));
  const [mine] = calls;
  if (mine?.call !== "mine" || calls.length > 1) return null;
  const flight = ball.find(({ kind, t0, t1 }) => kind === "flight" && t0 < mine.t && t1 > mine.t);
  const t = mine.t + HANDS.after;
  return flight && flight.t1 - t >= HANDS.takes ? { t, line: "hands" } : null;
};

const fromTheField = (script: PlayScript): Said =>
  underAFly(script) ?? (script.event.before.baseLayout[0] ? { t: SETTLED, line: "runner" } : null);

const atBat = ({ event, revealAt }: PlayScript): Said => {
  if (event.kind !== "pitch") return null;
  const { before, outcome, result } = event;
  const t = revealAt + REACTS;
  const full = before.balls === 3 && before.strikes === 2;
  if (full && (result === "strikeout" || result === "walk")) return { t, line: "battle" };
  if (outcome === "foul" && before.strikes === 2) return { t, line: "stay" };
  if (outcome === "ball" && before.strikes > 0) return { t, line: "eye" };
  return before.baseLayout.some(Boolean) ? { t: SETTLED, line: "go" } : null;
};

const benchCall = (script: PlayScript): Said => {
  const { event, duration } = script;
  if (event.kind !== "pitch" && event.kind !== "steal") return null;
  const mood = cosmeticFor(`bench:${event.before.gameInstanceId ?? ""}:${event.seq}`);
  const said = event.before.atBat === 1 ? atBat(script) : fromTheField(script);
  if (!said || said.t >= duration) return null;
  return mood.chance(said.line === "hands" ? SPEAKS_UP.hands : SPEAKS_UP.others) ? said : null;
};

/** The script, with what the bench has to say about it among its cues. */
export const withBenchCall = (script: PlayScript): PlayScript => {
  const said = benchCall(script);
  if (!said) return script;
  const cues = [...script.cues, { ...said, kind: "bench" as const }].sort((a, b) => a.t - b.t);
  return { ...script, cues };
};
