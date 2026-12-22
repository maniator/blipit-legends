import type { PlayEvent } from "@feat/gameplay/context/playEvents";

import { startNewEngineGame } from "./newEngine";
import { takeTurn } from "./takeTurn";

/** Every event of one complete game on the new engine, managed by the computer. */
export const playNewEngineGame = async (seed: number): Promise<PlayEvent[]> => {
  const game = startNewEngineGame(seed);
  const events: PlayEvent[] = [];
  let last = 0;
  game.playOut(() => {
    const news = game.events().filter(({ seq }) => seq > last);
    events.push(...news);
    last = news.at(-1)?.seq ?? last;
  });
  await takeTurn();
  return events;
};
