import type {
  EventBody,
  Game,
  GameEvent,
  Phase,
  Player,
  PlayerId,
  Ratings,
  Side,
} from "../contract";
import { battingRatings, playerOf } from "../people";
import type { Dice } from "../random";
import { diceFor } from "../random";
import { copy } from "./copy";
import { other } from "./seats";

/** A game being moved on, and the events so far. The caller's own game is never touched. */
export interface Work {
  game: Game;
  events: GameEvent[];
}

export const startWork = (game: Game): Work => {
  const { setup, ...rest } = game;
  return { game: { setup, ...copy(rest) }, events: [] };
};
export const emit = (work: Work, body: EventBody): void => {
  // Copied, because the play goes on changing after an event is written down.
  work.events.push({ n: work.game.nextEvent++, pitchNo: work.game.now.pitchNo, ...copy(body) });
};
export const go = (work: Work, phase: Phase): void => {
  work.game.phase = phase;
};
export const dice = (game: Game): Dice => diceFor(game.setup.seed, game.now.pitchNo);

export const batting = (game: Game): Side => game.now.batting;
export const fielding = (game: Game): Side => other(game.now.batting);
export const batterId = (game: Game): PlayerId => {
  const team = game.now.teams[batting(game)];
  return team.batting[team.up]!;
};
export const batterNow = (game: Game): Player =>
  playerOf(game.setup, batting(game), batterId(game));
/** The batter's ratings after the turns at bat they have had today. */
export const batterRatings = (game: Game): Ratings =>
  battingRatings(batterNow(game), game.now.teams[batting(game)].turns[batterId(game)]);
export const pitcherNow = (game: Game): Player => {
  const side = fielding(game);
  return playerOf(game.setup, side, game.now.teams[side].fielders.P);
};
