import type { Game, PlayerId, Setup } from "../contract";
import { batSide, isOutfield } from "../people";
import { TICKS } from "../physics";
import { diceFor } from "../random";
import { handsOf, startPlay, stepPlay } from "./play";
import { batterNow, fielding, pitcherNow } from "./work";

/** Dice no game ever uses: a game counts its pitches up from 0, these count down. */
const SPARE = 0x5ea1;
/** Races already run for a game. A race depends only on who is in it, so its result is kept. */
const known = new WeakMap<Setup, Map<string, number>>();

/**
 * The chance a runner steals the next base: the real race, run `tries` times with a fixed set of
 * spare dice, and counted. The same people in the same places always get the same number.
 */
export const stealChance = (game: Game, going: PlayerId, tries: number): number => {
  const { setup, now } = game;
  const { fielders, shift } = now.teams[fielding(game)];
  const bats = batSide(batterNow(game), pitcherNow(game));
  const base = now.bases.findIndex((r) => r?.id === going);
  const on = now.bases.map((r) => r?.id ?? "").join("/");
  const key = [on, base, tries, bats, shift, ...Object.values(fielders)].join();
  const races = known.get(setup) ?? new Map<string, number>();
  known.set(setup, races);
  const before = races.get(key);
  if (before !== undefined) return before;

  // One out, so that neither the inning nor the caution of the moment changes the race.
  const quiet: Game = { ...game, setup: { ...setup, tracks: false }, now: { ...now, outs: 1 } };
  const hands = handsOf(quiet);
  const speed = 39.5 * (1 + pitcherNow(quiet).ratings.velocity * 0.002);
  let safe = 0;
  for (let i = 0; i < tries; i++) {
    const dice = diceFor(SPARE, -1 - i);
    const play = startPlay(quiet, dice, {
      start: "steal",
      launch: null,
      flight: 17 / (speed + dice.normal("speed") * 2.8),
      going,
      batterRuns: false,
      bunt: false,
      away: null,
      outs: [],
    });
    // Nobody in the outfield can change a race to a base.
    play.fielders = play.fielders.filter((f) => !isOutfield(f.spot));
    const runner = play.runners.find((r) => r.id === going)!;
    // The race is decided at the bag; what happens after it doesn't matter here.
    while (runner.done === null && runner.touched === runner.from && play.tick < 6 * TICKS)
      if (stepPlay(play, hands, dice, [])) break;
    if (runner.done !== "out" && runner.touched > runner.from) safe++;
  }
  races.set(key, safe / tries);
  return safe / tries;
};
