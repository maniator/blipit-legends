import type { Game, PlayerId } from "../contract";
import { diceFor } from "../random";
import { handsOf, startPlay, stepPlay } from "../steps/play";
import { pitcherNow } from "../steps/work";

/** Runs a steal of the next base `tries` times with a game's own kind of dice, and counts the safe ones. */
export const raceSteals = (game: Game, going: PlayerId, tries: number, seed = 99): number => {
  const hands = handsOf(game);
  const from = game.now.bases.findIndex((r) => r?.id === going) + 1;
  const speed = 39.5 * (1 + pitcherNow(game).ratings.velocity * 0.002);
  let safe = 0;
  for (let i = 0; i < tries; i++) {
    const dice = diceFor(seed, i);
    const play = startPlay(game, dice, {
      ...{ start: "steal", launch: null, going, batterRuns: false, bunt: false },
      ...{ flight: 17 / (speed + dice.normal("speed") * 2.8), away: null, outs: [] },
    });
    const runner = play.runners.find((r) => r.id === going)!;
    while (runner.done === null && runner.touched === from)
      if (stepPlay(play, hands, dice, [])) break;
    if (runner.done !== "out" && runner.touched > from) safe++;
  }
  return safe / tries;
};
