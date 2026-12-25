import type { PitchEvent } from "@feat/gameplay/context/playEvents";

import {
  isCaught,
  isRunOnCatch,
  isTagUp,
  isThrownOutTagging,
  lostOnFly,
  tookABase,
} from "../../timeline/tagUps";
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

/** How the engine numbers the plate, counting on from first base. */
const HOME_BAG = 4;

const bankFor = (event: PitchEvent): Record<"third" | "second" | "both", string[]> | null => {
  if (event.result === "ground_out") return event.runs > 0 ? null : MOVED.MOVED_OVER;
  if (!isCaught(event)) return null;
  return event.runs > 0 ? MOVED.BEHIND_THE_RUN : MOVED.TAGGED_UP;
};

/** The catch, called with the runner who leaves on it. Nothing when everybody stays. */
export const runnerGoes = ({ deck }: Booth, event: PitchEvent, maxSeconds: number): BoothLine[] => {
  if (!isRunOnCatch(event)) return [];
  const { home, any } = MOVED.RUNNER_GOES;
  const bank = event.runs > 0 ? [...home, ...any] : any;
  return pbp(deck.draw(bank, {}, { maxSeconds, strict: true }), "electric", PRIORITY.call);
};

/** One runner scored on a caught ball, and another was out on it. */
export const isRunAndOut = (event: PitchEvent): boolean =>
  isCaught(event) &&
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
  { deck, going }: Booth,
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
  const goes = moved.length > 1 ? "both" : to === 2 ? "third" : "second";
  // Whoever was seen leaving only has to arrive.
  const arrives =
    going === event.seq && !event.runs && goes !== "both" && MOVED.RUNNER_ARRIVES[goes];
  const short = arrives ? deck.draw(arrives, {}, { maxSeconds, strict: true }) : null;
  if (short) return pbp(short, "excited", PRIORITY.run);
  const text = deck.draw(
    bank[goes],
    { ...tokens, runner: runner?.named ? runner.short : undefined, ifFromSecond: flag(from === 1) },
    { maxSeconds, strict: true },
  );
  return pbp(text, isTagUp(event) ? "excited" : "engaged", PRIORITY.run);
};

/** A caught ball that cost a runner too, or null when nobody was caught off the bag. */
export const outOnFly = (event: PitchEvent): readonly string[] | null => {
  if (!lostOnFly(event)) return null;
  return isThrownOutTagging(event)
    ? MOVED.RUNNER_OUT_ON_FLY.tagging
    : MOVED.RUNNER_OUT_ON_FLY.offTheBag;
};

/** The run on a fly ball whose runner was called as he left, or null for the usual words. */
export const scoresOnFly = (
  { deck, going }: Booth,
  event: PitchEvent,
  maxSeconds: number,
): string | null => {
  if (going !== event.seq) return null;
  const challenged = event.recorded?.steps.some(
    (step) => step.type === "threw" && step.to === HOME_BAG,
  );
  const { home, challenged: close } = MOVED.RUNNER_ARRIVES;
  return deck.draw(challenged ? [...close, ...home] : home, {}, { maxSeconds, strict: true });
};

/** The runner who was out on a catch that has been called already, or null when nobody was. */
export const runnerToo = (
  { deck }: Booth,
  event: PitchEvent,
  maxSeconds: number,
): string | null => {
  if (!lostOnFly(event)) return null;
  const bank = isThrownOutTagging(event) ? MOVED.RUNNER_ARRIVES.out : MOVED.RUNNER_TOO;
  return deck.draw(bank, {}, { maxSeconds });
};
