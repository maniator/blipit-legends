import type { BoothMemory } from "../memory";
import type { BoothView } from "../view";
import type { Moment } from "./parse";

/** True of the game as a whole, whoever is up. */
export const gameMoments = ({ state }: BoothView, inning = state.inning): Moment[] => {
  const [away, home] = state.score;
  const margin = Math.abs(away - home);
  const holds: [Moment, boolean][] = [
    ["any", true],
    ["early", inning <= 3],
    ["late", inning >= 7],
    ["extras", inning > 9],
    ["close_late", inning >= 7 && margin <= 1],
    ["blowout", inning >= 5 && margin >= 6],
    ["scoreless", inning >= 4 && away + home === 0],
    ["slugfest", away + home >= 10],
  ];
  return holds.filter(([, on]) => on).map(([moment]) => moment);
};

/** Also true of this pitcher, batter and count. */
export const pitchMoments = (view: BoothView, memory: BoothMemory): Moment[] => {
  const { state } = view;
  const holds: [Moment, boolean][] = [
    ["runner_first", Boolean(state.baseLayout[0]) && view.runnersOn === 1],
    ["loaded", view.runnersOn === 3],
    ["full_count", state.balls === 3 && state.strikes === 2],
    ["long_at_bat", memory.pitchesThisAtBat() >= 7],
    ["two_out", state.outs === 2],
    ["tiring", view.pitches > 90],
    ["dealing", (view.pitcherLine?.strikeoutsRecorded ?? 0) >= 6],
  ];
  return [...gameMoments(view), ...holds.filter(([, on]) => on).map(([moment]) => moment)];
};
