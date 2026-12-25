import type { PitchEvent, RunnerMove } from "@feat/gameplay/context/playEvents";

import type { BoothLine } from "../types";
import type { Booth } from "./context";
import { pbp, PRIORITY } from "./context";
import { spokenPlayer } from "./names";
import * as MOVED from "./phrases/advances";
import type { Tokens } from "./tokens";
import { flag } from "./tokens";
import type { BoothView } from "./view";

/** Time kept free for saying what the runners did. */
export const ADVANCE_SECONDS = 2.4;

const CAUGHT: ReadonlySet<PitchEvent["result"]> = new Set([
  "fly_out",
  "line_out",
  "pop_out",
  "sacrifice_fly",
]);

const tookABase = ({ from, to }: RunnerMove): boolean =>
  typeof from === "number" && typeof to === "number" && to > from;

const isInTheAir = ({ contact }: PitchEvent): boolean =>
  contact !== null && !["weak_grounder", "hard_grounder", "bunt"].includes(contact);

/** Did a runner tag up and take a base on a catch? */
export const isTagUp = (event: PitchEvent): boolean =>
  CAUGHT.has(event.result) && event.moves.some(tookABase);

const bankFor = (event: PitchEvent): Record<"third" | "second" | "both", string[]> | null => {
  if (event.result === "ground_out") return event.runs > 0 ? null : MOVED.MOVED_OVER;
  if (!CAUGHT.has(event.result)) return null;
  return event.runs > 0 ? MOVED.BEHIND_THE_RUN : MOVED.TAGGED_UP;
};

/** One runner scored on a caught ball, and another was out on it. */
export const isRunAndOut = (event: PitchEvent): boolean =>
  CAUGHT.has(event.result) &&
  event.runs > 0 &&
  event.outs === 2 &&
  event.moves.some(({ from, to }) => typeof from === "number" && to === "out");

/** Is there something to say about the runners, besides who was out? */
export const hasAdvance = (event: PitchEvent): boolean => {
  if (event.endsGame || event.endsHalf || isRunAndOut(event)) return false;
  return bankFor(event) !== null && event.moves.some(tookABase);
};

/** The second out on a caught ball that brought in a run. */
export const outBehindTheRun = ({ deck }: Booth, tokens: Tokens): BoothLine[] =>
  pbp(deck.draw(MOVED.OUT_BEHIND_THE_RUN, tokens), "excited", PRIORITY.call);

/** The runner who moved up while somebody else was out. */
export const advanceLine = (
  { deck }: Booth,
  view: BoothView,
  event: PitchEvent,
  tokens: Tokens,
  maxSeconds: number,
): BoothLine[] => {
  const bank = hasAdvance(event) && bankFor(event);
  if (!bank) return [];
  const moved = event.moves.filter(tookABase);
  const [{ playerId, from, to }] = moved;
  const runner = playerId ? spokenPlayer(view.state, view.batting, playerId) : null;
  const text = deck.draw(
    bank[moved.length > 1 ? "both" : to === 2 ? "third" : "second"],
    { ...tokens, runner: runner?.named ? runner.short : undefined, ifFromSecond: flag(from === 1) },
    { maxSeconds, strict: true },
  );
  return pbp(text, "engaged", PRIORITY.run);
};

/** A caught ball that cost a runner too, or null when nobody was caught off the bag. */
export const outOnFly = (event: PitchEvent): readonly string[] | null => {
  // A run comes first, and nobody has words here for three at once.
  const isCaught = isInTheAir(event) || CAUGHT.has(event.result);
  if (!isCaught || event.outs !== 2 || event.runs > 0) return null;
  const out = event.moves.find(({ from, to }) => typeof from === "number" && to === "out");
  if (!out) return null;
  return out.outAt === undefined || out.outAt === out.from
    ? MOVED.RUNNER_OUT_ON_FLY.offTheBag
    : MOVED.RUNNER_OUT_ON_FLY.tagging;
};

/** The runner who was out on a catch that has been called already, or null when nobody was. */
export const runnerToo = ({ deck }: Booth, event: PitchEvent): string | null => {
  if (!outOnFly(event)) return null;
  const outs = event.recorded?.steps.flatMap((s) => (s.type === "out" ? [s.out.how] : [])) ?? [];
  // Between two bags the record names no base, so a long fly tells that he went for the next one.
  const ifThrownOut = flag(event.result === "fly_out" && outs.includes("tag"));
  return deck.draw(MOVED.RUNNER_TOO, { ifThrownOut });
};
