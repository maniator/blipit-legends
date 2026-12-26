import type { PitchEvent, RunnerMove } from "@feat/gameplay/context/playEvents";

import type { BoothLine } from "../types";
import type { Booth } from "./context";
import { pbp, PRIORITY } from "./context";
import * as OUTS from "./phrases/outs";
import type { Tokens } from "./tokens";
import { flag } from "./tokens";

/** The runner who was out first, and where: null for a tag between two bags. */
const firstOutOf = ({ moves, recorded }: PitchEvent): RunnerMove | undefined => {
  const step = recorded?.steps.find(({ type }) => type === "out");
  const id = step?.type === "out" ? step.out.id : null;
  const out = moves.filter(({ to }) => to === "out");
  // Without a record, the picture shows the lead runner out first.
  return (
    out.find(({ playerId }) => id !== null && playerId === id) ??
    out.sort((a, b) => (b.outAt ?? 0) - (a.outAt ?? 0))[0]
  );
};

/** Second, then first: the turn that the calls by number were written for. */
const isTurn = (event: PitchEvent): boolean =>
  firstOutOf(event)?.outAt === 1 &&
  event.moves.some(({ from, to, outAt }) => from === "batter" && to === "out" && outAt === 0);

/**
 * A runner is out, and the ball may go on to first. Takes nothing from how the play ends, and not
 * even from the time there is, so the words are the same whether or not a second out follows.
 */
export const firstOut = (booth: Booth, event: PitchEvent): BoothLine[] => {
  const at = firstOutOf(event)?.outAt;
  const facts = { ifSecond: flag(at === 1), ifBag: flag(at !== undefined) };
  const lines = pbp(booth.deck.draw(OUTS.FIRST_OUT, facts), "excited", PRIORITY.call);
  if (lines.length) booth.outs = { seq: event.seq, second: null };
  return lines;
};

/** The ball is in the glove for the second out. Nobody counts to two who has not said one. */
export const secondOut = (booth: Booth, event: PitchEvent): BoothLine[] => {
  const counted = booth.outs?.seq === event.seq;
  const text = booth.deck.draw(OUTS.SECOND_OUT, { ifTurn: flag(counted && isTurn(event)) });
  booth.outs = { seq: event.seq, second: text };
  return pbp(text, "electric", PRIORITY.call);
};

/** Was the ball thrown on to first for a second out? */
const wentForTwo = ({ recorded }: PitchEvent): boolean => {
  const steps = recorded?.steps ?? [];
  const out = steps.findIndex(({ type }) => type === "out");
  return out >= 0 && steps.slice(out).some((step) => step.type === "threw" && step.to === 1);
};

/**
 * What is left to say when the outs have been called as they were made. Undefined when they have
 * not been, and null when there is nothing to add.
 */
export const afterTheOuts = (
  { deck, outs }: Booth,
  event: PitchEvent,
  { tokens, maxSeconds }: { tokens: Tokens; maxSeconds: number },
): string | null | undefined => {
  if (outs?.seq !== event.seq) return undefined;
  if (event.result === "fielders_choice")
    return deck.draw(OUTS.ONLY_ONE, { ...tokens, ifThrow: flag(wentForTwo(event)) });
  // Nothing was said of the second out, so it is told now.
  if (outs.second === null) return undefined;
  // A run is the bigger news, and nobody has to hear "double play" twice.
  if (event.runs > 0 || /double play/i.test(outs.second)) return null;
  const facts = { ...tokens, ifTurn: flag(isTurn(event)) };
  return deck.draw(OUTS.TURNED, facts, { maxSeconds, strict: true });
};
