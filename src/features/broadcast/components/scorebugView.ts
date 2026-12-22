import type { PlayEvent, State } from "@feat/gameplay/context/index";
import { readingText } from "@feat/gameplay/context/pitchLocation";

import {
  currentBatterId,
  currentPitcher,
  fieldingTeam,
  finalInning,
  ordinal,
  playerName,
} from "./gameFacts";

export interface BaseView {
  occupied: boolean;
  /** Full name; null when the base is empty. */
  runner: string | null;
}

export interface ScorebugView {
  score: readonly [number, number];
  inning: number;
  half: 0 | 1;
  balls: number;
  strikes: number;
  outs: number;
  bases: readonly [BaseView, BaseView, BaseView];
  batter: string;
  pitcher: string;
  pitchCount: number;
  final: boolean;
}

/**
 * How hard the pitch of this play was and what it was. Null where nothing measured it. The new
 * engine tells a steal as a play of its own, right after the pitch it came with.
 */
export const pitchReading = (play: PlayEvent | null): string | null => {
  if (play?.kind !== "pitch" && play?.kind !== "steal") return null;
  const reading = play.after.atBatPitches?.at(-1)?.reading;
  return reading ? readingText(reading) : null;
};

const EMPTY: BaseView = { occupied: false, runner: null };

/** Everything the scorebug shows, read from the state the audience is allowed to know. */
export const scorebugView = (state: State): ScorebugView => {
  const base = (index: 0 | 1 | 2): BaseView =>
    state.baseLayout[index]
      ? { occupied: true, runner: playerName(state, state.atBat, state.baseRunnerIds[index]) }
      : EMPTY;
  return {
    score: state.score,
    inning: finalInning(state),
    half: state.atBat,
    balls: state.balls,
    strikes: state.strikes,
    outs: state.outs,
    bases: [base(0), base(1), base(2)],
    batter: playerName(state, state.atBat, currentBatterId(state)),
    pitcher: currentPitcher(state).name,
    pitchCount: state.pitcherPitchCount[fieldingTeam(state)],
    final: state.gameOver,
  };
};

/**
 * The simulator moves to the next half in the same step as the third out. While that play is
 * still on air, keep its inning and matchup and show three outs, as a telecast would.
 */
export const thirdOutView = (event: PlayEvent): ScorebugView | null => {
  if (event.kind !== "pitch" && event.kind !== "steal") return null;
  if (!event.endsHalf || event.before.outs + event.outs < 3) return null;
  const team = fieldingTeam(event.before);
  return {
    ...scorebugView(event.before),
    score: event.after.score,
    balls: 0,
    strikes: 0,
    outs: 3,
    bases: [EMPTY, EMPTY, EMPTY],
    pitchCount: event.after.pitcherPitchCount[team],
  };
};

const plural = (count: number, word: string): string => `${count} ${word}${count === 1 ? "" : "s"}`;

export const describeCount = (view: ScorebugView): string =>
  `${plural(view.balls, "ball")}, ${plural(view.strikes, "strike")}, ${plural(view.outs, "out")}`;

export const describeBases = (view: ScorebugView): string => {
  const names = ["first", "second", "third"];
  const runners = view.bases.flatMap((base, i) =>
    base.occupied ? [`${base.runner} on ${names[i]}`] : [],
  );
  return runners.length > 0 ? runners.join(", ") : "Bases empty";
};

/** Complete situation in words, for screen readers. */
export const describeSituation = (
  view: ScorebugView,
  teamNames: readonly [string, string],
): string => {
  const score = `${teamNames[0]} ${view.score[0]}, ${teamNames[1]} ${view.score[1]}`;
  if (view.final) return `Final. ${score}.`;
  const half = view.half === 0 ? "Top" : "Bottom";
  return [
    `${half} of the ${ordinal(view.inning)}. ${score}.`,
    `${describeCount(view)}.`,
    `${describeBases(view)}.`,
    `${view.batter} batting.`,
    `${view.pitcher} pitching, ${plural(view.pitchCount, "pitch").replace("pitchs", "pitches")}.`,
  ].join(" ");
};
