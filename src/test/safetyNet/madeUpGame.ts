import { random } from "@shared/utils/rng";

/**
 * Stands in for the game engine, so recorded seasons don't change when games are played differently.
 * It draws the score from the shared random numbers, as the engine does, so a season that forgets to
 * set each game's own seed first gets other scores.
 */
export const playMadeUpGame = () => ({
  homeScore: Math.floor(random() * 10),
  awayScore: Math.floor(random() * 10),
  innings: 9,
  completedAt: Date.now(),
});
