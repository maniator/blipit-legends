import type { Game, PlayerId, Setup } from "../contract";
import { batSide, FIELD_SPOTS, isOutfield } from "../people";
import { TICKS } from "../physics";
import { bell, type Dice, diceFor } from "../random";
import { handsOf, startPlay, stepPlay } from "./play";
import { batterNow, fielding, pitcherNow } from "./work";

/** Dice no game ever uses: a game counts its pitches up from 0, these count down. */
const SPARE = 0x5ea1;
/** Races already run for a game: safe or out, by who is in the race. That is all it depends on. */
const known = new WeakMap<Setup, Map<string, boolean[]>>();

const share = (x: number): number => x - Math.floor(x);
/**
 * Dice for one race. The jump decides most races, so good and bad jumps come up exactly as often
 * as they should (a sequence that fills the square evenly) and a few hundred races are enough.
 */
const raceDice = (race: number, going: PlayerId): Dice => {
  const dice = diceFor(SPARE, -1 - race);
  const jump = bell(share(0.5 + race * 0.7548776662466927), share(0.5 + race * 0.5698402909980532));
  return {
    chance: dice.chance,
    normal: (...key) => (key[0] === "jump" && key[1] === going ? jump : dice.normal(...key)),
  };
};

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
  // Nobody in the outfield can change a race to a base.
  const infield = FIELD_SPOTS.filter((spot) => !isOutfield(spot)).map((spot) => fielders[spot]);
  const key = [on, base, bats, shift, ...infield].join();
  const races = known.get(setup) ?? new Map<string, boolean[]>();
  known.set(setup, races);
  const ends = races.get(key) ?? [];
  races.set(key, ends);

  // One out, so that neither the inning nor the caution of the moment changes the race.
  const quiet: Game = { ...game, setup: { ...setup, tracks: false }, now: { ...now, outs: 1 } };
  const hands = handsOf(quiet);
  const speed = 39.5 * (1 + pitcherNow(quiet).ratings.velocity * 0.002);
  for (let i = ends.length; i < tries; i++) {
    const dice = raceDice(i, going);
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
    play.fielders = play.fielders.filter((f) => !isOutfield(f.spot));
    const runner = play.runners.find((r) => r.id === going)!;
    // The race is decided at the bag; what happens after it doesn't matter here.
    while (runner.done === null && runner.touched === runner.from && play.tick < 6 * TICKS)
      if (stepPlay(play, hands, dice, [])) break;
    ends.push(runner.done !== "out" && runner.touched > runner.from);
  }
  return ends.slice(0, tries).filter(Boolean).length / tries;
};
