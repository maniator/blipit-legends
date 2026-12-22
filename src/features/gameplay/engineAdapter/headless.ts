import { getDefaultDecisionValues } from "@feat/gameplay/context/managerDecisionValues";
import { type ManagerChoices, type NewGame, throwPitch } from "@feat/gameplay/context/newEngine";
import type { HeadlessGame, HeadlessGameOptions } from "@feat/gameplay/sim/headless";
import { MAX_PITCHES, setUpGame, withOwnRandomness } from "@feat/gameplay/sim/headless";
import { appLog } from "@shared/utils/logger";
import { getSeed } from "@shared/utils/rng";

import { newEngine } from "./session";

/** A game takes half a second or more, so the page gets a turn this often. */
const TURN_MS = 30;

/** Lets the page draw and answer taps. Unlike a timer, it isn't slowed down in a hidden tab. */
const letPageGoOn = (): Promise<void> =>
  new Promise((resolve) => {
    const { port1, port2 } = new MessageChannel();
    port1.onmessage = () => {
      port1.close();
      resolve();
    };
    port2.postMessage(null);
  });

/**
 * Plays the game described by `setup` on the new engine, from its seed to the last out: the same
 * game that somebody who only watches would see, with the manager settings as they come. Stores
 * nothing.
 * @returns Null when the new engine can't play these teams.
 */
export const runNewEngineGameSim = async ({
  setup,
}: Pick<HeadlessGameOptions, "setup">): Promise<HeadlessGame | null> => {
  const choices: ManagerChoices = {
    managerMode: false,
    managedTeam: 0,
    strategy: "balanced",
    decisionValues: getDefaultDecisionValues(),
  };
  // Only the start draws from the generator that a game on screen may be using too.
  const started = withOwnRandomness(setup.seed, () => {
    try {
      return newEngine.start(setUpGame(setup), getSeed() ?? 0);
    } catch (error) {
      appLog.error("The new engine can't play these teams:", error);
      return null;
    }
  });
  if (!started) return null;
  let game: NewGame = started;
  let turnStarted = performance.now();
  for (let pitch = 0; !game.view.gameOver; pitch++) {
    if (pitch >= MAX_PITCHES)
      throw new Error(`The game with seed ${setup.seed} did not end after ${pitch} pitches`);
    game = newEngine.act(game, throwPitch(choices)).game;
    if (performance.now() - turnStarted < TURN_MS) continue;
    await letPageGoOn();
    turnStarted = performance.now();
  }
  return { finalState: game.view, rngState: null };
};
