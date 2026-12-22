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
  game.playOut();
  const { score, inning, atBat } = game.view();
  return { line: game.log.at(-1), score, inning, atBat };
};

describe("how an out is told", () => {
  it("doesn't call a ball in the air that dropped a ground ball", () => {
    const told = new Map<string, number>();
    for (let seed = 1; seed <= 12 && told.size < 2; seed++) {
      const game = startNewEngineGame(seed);
      let said = 0;
      game.playOut(() => {
        const event = game.events().at(-1);
        const lines = game.log.slice(said);
        said = game.log.length;
        if (event?.kind !== "pitch") return;
        const grounded = event.contact?.endsWith("grounder");
        for (const start of ["Ground ball to the infield", "The ball drops in"]) {
          if (!lines.some((line) => line.startsWith(start))) continue;
          told.set(start, (told.get(start) ?? 0) + 1);
          expect(grounded, lines.join(" / ")).toBe(start.startsWith("Ground"));
        }
      });
    }
    expect(told.size).toBe(2);
  }, 30_000);
});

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
    expect(score[1]).toBeGreaterThan(score[0]);
    expect(line).toBe("Walk-off! Hosts win!");
  });

  it("tells a visitors' win as the end of the ball game", () => {
    const { line } = lastLine(1, (now) => {
      Object.assign(now, { batting: 1, outs: 2, score: [9, 0] });
    });
    expect(line).toBe("That's the ball game! Visitors win!");
  });
});
