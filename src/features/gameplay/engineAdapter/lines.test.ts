import type { Situation } from "@blipit/engine";
import type { State } from "@feat/gameplay/context/index";
import { describe, expect, it } from "vitest";

import { startNewEngineGame } from "@test/helpers/newEngine";

import { changeLine } from "./lines";
import { contactOf, type Play } from "./play";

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

const metres = (m: number, angle: number) =>
  contactOf({
    bunt: false,
    over: { launch: { angle, speed: 35, spray: 0 }, landing: [0, m] },
  } as unknown as Play);

/** Gives fly balls a runner who may tag up, when nobody is on. */
const someoneOnSecond = ({ bases, batting, teams }: Situation): void => {
  if (bases.some(Boolean)) return;
  const [side, field] = [teams[batting], teams[1 - batting]];
  const id = side.batting[(side.up + 8) % 9];
  bases[1] = { id, pitcher: field.fielders.P, earned: true };
};

describe("how an out is told", () => {
  it("calls a high ball a pop-up only over the infield", () => {
    expect(metres(30, 60)).toBe("pop_up");
    expect(metres(70, 60)).toBe("medium_fly");
    expect(metres(100, 55)).toBe("deep_fly");
  });

  it.each([
    { pitches: 90, inning: 6, arms: 1, why: "pitcher fatigue becoming a concern" },
    { pitches: 40, inning: 4, arms: 1, why: "looking for a fresh arm" },
    { pitches: 40, inning: 8, arms: 2, why: "pitcher fatigue becoming a concern" },
    { pitches: 5, inning: 9, arms: 2, why: "looking fresh arm late in the game" },
  ])("says why the computer changes pitchers: $why", ({ pitches, inning, arms, why }) => {
    const view = startNewEngineGame(1).view();
    const [away, [line]] = view.pitcherGameLog;
    const before: State = {
      ...view,
      inning,
      pitcherPitchCount: [0, pitches],
      pitcherGameLog: [away, Array.from({ length: arms }, () => line)],
    };
    const change = { side: 1, as: "pitch", by: "computer", out: "H-arm1", in: "H-arm2" } as const;
    const event = { ...change, type: "changed", stays: false, n: 1, pitchNo: 1 } as const;
    expect(changeLine(event, before, 0.5)).toBe(`Hosts manager: H Arm 2 now pitching (${why}).`);
  });

  it("tells of nobody moving up on a catch that ends the half", () => {
    let [ends, tagged] = [0, 0];
    // Until a runner has also tagged up with fewer than two outs, which is still told of.
    for (let seed = 1; seed <= 80 && (ends === 0 || tagged === 0); seed++) {
      const game = startNewEngineGame(seed);
      let said = 0;
      game.playOut(() => {
        const event = game.events().at(-1);
        const lines = game.log.slice(said);
        said = game.log.length;
        game.arrange(someoneOnSecond);
        if (event?.kind !== "pitch" || !/^(fly|pop|line)_out$/.test(event.result ?? "")) return;
        const tags = lines.some((line) => line.startsWith("Runner tags up from second"));
        if (!event.endsHalf) return void (tagged += Number(tags));
        const runners = event.moves.filter(({ from, to }) => from !== "batter" && to !== "out");
        ends += runners.length;
        expect(tags).toBe(false);
        for (const { from, to } of runners) expect(to).toBe(from);
      });
    }
    expect(ends).toBeGreaterThan(0);
    expect(tagged).toBeGreaterThan(0);
  }, 30_000);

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
        for (const start of ["Ground ball to the infield", "Nobody catches it"]) {
          if (!lines.some((line) => line.startsWith(start))) continue;
          told.set(start, (told.get(start) ?? 0) + 1);
          expect(grounded, lines.join(" / ")).toBe(start.startsWith("Ground"));
        }
      });
    }
    expect(told.size).toBe(2);
  }, 30_000);
});

describe("how a pitch is told", () => {
  it("tells checked swings, foul tips and the kinds of fouls apart", () => {
    const wanted = [
      /checks his swing — ball/,
      /tries to hold up, but he went — strike/,
      /checks his swing, and the (first|third)-base umpire says he held up — /,
      /checks his swing, and the (first|third)-base umpire says he went — strike/,
      /foul tip into the glove — strike [12]\./,
      /foul tip into the glove — strike three! He's out!/,
      /foul ball straight back — /,
      /foul ball down the (first|third)-base side — /,
      /foul ball into the stands on the (first|third)-base side — /,
      /foul ball, popped up out of reach — /,
      /foul ball into the dirt at the plate — /,
      /^(Popped up foul|Foul fly) — /,
    ];
    let missing = wanted;
    for (let seed = 1; seed <= 40 && missing.length > 0; seed++) {
      const game = startNewEngineGame(seed);
      game.playOut();
      missing = missing.filter((words) => !game.log.some((line) => words.test(line)));
    }
    expect(missing).toEqual([]);
  }, 60_000);

  it("counts a foul tip as a miss, and a swing held up as a pitch let go", () => {
    let [tips, held] = [0, 0];
    for (let seed = 1; seed <= 12 && (tips === 0 || held === 0); seed++) {
      const game = startNewEngineGame(seed);
      let said = 0;
      game.playOut(() => {
        const event = game.events().at(-1);
        const lines = game.log.slice(said);
        said = game.log.length;
        if (event?.kind !== "pitch") return;
        if (lines.some((line) => line.includes("foul tip"))) {
          tips++;
          expect(event).toMatchObject({ outcome: "swinging_strike", swung: true });
        }
        if (lines.some((line) => /(checks his swing|held up) — ball/.test(line))) {
          held++;
          expect(event).toMatchObject({ outcome: "ball", swung: false });
        }
      });
    }
    expect(tips).toBeGreaterThan(0);
    expect(held).toBeGreaterThan(0);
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
    let walkOffs = 0;
    for (let seed = 1; seed <= 10; seed++) {
      const { line, score } = lastLine(seed, (now) => {
        Object.assign(now, { batting: 1, score: [3, 3] });
        now.bases[2] = { id: "H9", pitcher: "A-arm1", earned: true };
        now.teams[1].up = 0;
      });
      // The home team can only win in its own half from here. Why the computer stole on the last
      // pitch is told before this line, never after it.
      if (score[1] > score[0]) walkOffs++;
      expect(line).toBe(
        score[1] > score[0] ? "Walk-off! Hosts win!" : "That's the ball game! Visitors win!",
      );
    }
    expect(walkOffs).toBeGreaterThan(0);
  });

  it("tells a visitors' win as the end of the ball game", () => {
    const { line } = lastLine(1, (now) => {
      Object.assign(now, { batting: 1, outs: 2, score: [9, 0] });
    });
    expect(line).toBe("That's the ball game! Visitors win!");
  });
});
