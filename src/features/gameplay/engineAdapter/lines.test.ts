import type { Situation } from "@blipit/engine";
import { describe, expect, it } from "vitest";

import { startNewEngineGame } from "@test/helpers/newEngine";

/** The last line of a game that is played on from this situation in the ninth. */
const lastLine = (seed: number, change: (now: Situation) => void) => {
  const game = startNewEngineGame(seed);
  game.pitch();
  game.arrange((now) => {
    Object.assign(now, { inning: 9, outs: 0, balls: 0, strikes: 0, bases: [null, null, null] });
    change(now);
  });
  while (!game.view().gameOver) game.pitch();
  const { score, inning, atBat } = game.view();
  return { line: game.log.at(-1), score, inning, atBat };
};

describe("how the end of a game is told", () => {
  it("320#10: no walk-off when the home team already led after the top of the ninth", () => {
    const { line, score } = lastLine(1, (now) => {
      Object.assign(now, { batting: 0, outs: 2, score: [0, 9] });
    });
    expect(score[1]).toBe(9);
    expect(line).toBe("Hosts win! No need to play the bottom of the 9th.");
  });

  it("tells a walk-off only when the winning run ends the game", () => {
    const { line, score } = lastLine(1, (now) => {
      Object.assign(now, { batting: 1, score: [3, 3] });
      now.bases[2] = { id: "H9", pitcher: "A-arm1", earned: true };
      now.teams[1].up = 0;
    });
    expect(line).toBe(
      score[1] > score[0] ? "Walk-off! Hosts win!" : "That's the ball game! Visitors win!",
    );
    expect(score[1]).toBeGreaterThan(score[0]);
  });

  it("tells a visitors' win as the end of the ball game", () => {
    const { line } = lastLine(1, (now) => {
      Object.assign(now, { batting: 1, outs: 2, score: [9, 0] });
    });
    expect(line).toBe("That's the ball game! Visitors win!");
  });
});
