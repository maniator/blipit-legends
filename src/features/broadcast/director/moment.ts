import { buildView, leverage } from "@feat/broadcast/booth/writer/view";
import type { PlayEvent, State } from "@feat/gameplay/context/index";

/**
 * Which at-bats are worth stopping for when a viewer skips ahead. Everything here looks only at
 * the situation before a pitch, so stopping never hints at what is about to happen.
 */

/** Late and close, or a rally in a game still in reach: about four at-bats in a typical game. */
const TENSE = 0.6;

/** The very next pitch or steal could be the last of the game. */
export const couldEndGame = (state: State): boolean => {
  if (state.gameOver || state.inning < 9) return false;
  const batting = state.atBat;
  const deficit = state.score[1 - batting] - state.score[batting];
  const runners = state.baseLayout.filter(Boolean).length;
  const outsAtOnce = state.baseLayout[0] ? 2 : 1;
  const lastOut = deficit > 0 && state.outs + outsAtOnce >= 3;
  const walkOff = batting === 1 && runners + 1 > deficit;
  return lastOut || walkOff;
};

export const isTense = (state: State): boolean =>
  !state.gameOver && leverage(buildView(state)) >= TENSE;

/**
 * Whether to stop and watch what follows this play. A game never ends without at least one stop,
 * so one with no tense at-bat left stops for its last out.
 */
export const isBigMomentNext = (event: PlayEvent): boolean => {
  if (event.kind !== "pitch" && event.kind !== "steal") return false;
  const { after } = event;
  const newAtBat = event.endsHalf || (event.kind === "pitch" && event.result !== null);
  // A steal can bring the end within reach in the middle of an at-bat.
  if (newAtBat || event.kind === "steal") {
    if (couldEndGame(after)) return true;
  }
  return newAtBat && isTense(after);
};
