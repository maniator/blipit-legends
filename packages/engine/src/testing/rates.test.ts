import { beforeAll, describe, expect, it } from "vitest";

import { takeTurn } from "../../takeTurn";
import type { GameEvent, Setup } from "../contract";
import { batSide, playerOf } from "../people";
import { playGame, testSetup } from "./index";

/** `ENGINE_GAMES=1000` measures closely. Fewer games get wider ranges, for the luck in them. */
const GAMES = Number(process.env.ENGINE_GAMES ?? 60);

type PlayOver = Extract<GameEvent, { type: "playOver" }>;
const isInfield = ({ fieldedBy }: PlayOver) => fieldedBy !== null && !fieldedBy.endsWith("F");

const tally = async (games: number) => {
  const count: Record<string, number> = {};
  const add = (what: string, by = 1) => (count[what] = (count[what] ?? 0) + by);
  for (let seed = 1; seed <= games; seed++) {
    await takeTurn();
    const setup = testSetup(seed, { spread: 8 });
    const { closed } = playGame(setup);
    for (const e of closed.flatMap((half) => half.events)) {
      if (e.type === "stopped") add("stopped");
      if (
        (e.type === "missed" && e.how === "dive") ||
        (e.type === "fielded" && e.effort === "dive")
      )
        add("dives");
      if (e.type !== "playOver") continue;
      const { batter, outs } = e.ruling;
      if (outs.length === 3) add("triple plays");
      if (!batter || !e.launch) continue;
      if (Math.abs(e.launch.spray) < 45) {
        add("fair");
        add("angle off center", Math.abs(e.launch.spray));
        const kind = e.launch.angle < 10 ? "grounders" : "in the air";
        const side = batSide(
          playerOf(setup, e.batting, e.batter),
          playerOf(setup, e.batting === 0 ? 1 : 0, e.pitcher),
        );
        const pulled = e.launch.spray * (side === "R" ? -1 : 1);
        add(kind);
        if (pulled > 15) add(`${kind} pulled`);
        if (pulled < -15) add(`${kind} the other way`);
      }
      add(batter);
      if (batter === "single" && isInfield(e)) add("infield hits");
    }
  }
  return count;
};

// Runs, hits, steals and the like are in `majors.test.ts`.
describe("whole games between average teams", () => {
  let count: Record<string, number> = {};
  const teams = GAMES * 2;
  beforeAll(
    async () => {
      count = await tally(GAMES);
    },
    600_000 + GAMES * 3000,
  );

  it.each([
    ["error", 0.2, 0.36],
    ["infield hits", 0.5, 1.05],
    ["dives", 0.8, 1.8],
  ] as const)("%s: %d to %d for each team in a game", (what, low, high) => {
    const luck = GAMES >= 1000 ? 0 : 2.5 * Math.sqrt((low + high) / 2 / teams);
    const rate = (count[what] ?? 0) / teams;
    expect(rate).toBeGreaterThan(low - luck);
    expect(rate).toBeLessThan(high + luck);
  });

  it("send more balls up the middle than down the lines", () => {
    // Spread evenly from line to line they would be 22.5 degrees off center.
    const average = count["angle off center"]! / count.fair!;
    expect(average).toBeGreaterThan(16);
    expect(average).toBeLessThan(20);
  });

  it("have grounders pulled about three times as often as hit the other way", () => {
    const share = (what: string, of: string) => count[what]! / count[of]!;
    expect(share("grounders pulled", "grounders")).toBeGreaterThan(0.43);
    expect(share("grounders pulled", "grounders")).toBeLessThan(0.55);
    expect(share("grounders the other way", "grounders")).toBeLessThan(0.22);
    expect(share("in the air pulled", "in the air")).toBeLessThan(0.4);
  });

  it("never leave a play that doesn't end, and hardly ever make a triple play", () => {
    expect(count.stopped ?? 0).toBe(0);
    expect(count["triple plays"] ?? 0).toBeLessThanOrEqual(2 + GAMES / 150);
  });
});

describe("a team's gloves", () => {
  /** The same average teams, but one of them fields better or worse: first one, then the other. */
  const wins = async (fielding: number, games: number): Promise<number> => {
    let won = 0;
    for (let seed = 1; seed <= games; seed++) {
      await takeTurn();
      const setup = structuredClone(testSetup(seed, { spread: 5 })) as Setup;
      for (const side of [0, 1] as const) {
        for (const team of [0, 1] as const)
          for (const { ratings } of Object.values(setup.teams[team].players))
            Object.assign(ratings, { fielding: team === side ? fielding : 0 });
        const { score } = playGame(setup).game.now;
        if (score[side] > score[side === 0 ? 1 : 0]) won++;
      }
    }
    return won / games / 2;
  };

  // A rating of 100 in the editor is 13.3 here, 60 is 0 and 0 is -20. It takes many games to see.
  it.runIf(GAMES >= 1000).each([
    [40 / 3, 0.58],
    [-20, 0.41],
  ])(
    "rated %d win about %d of their games",
    async (fielding, share) => {
      expect(Math.abs((await wins(fielding, GAMES)) - share)).toBeLessThan(0.03);
    },
    GAMES * 6000,
  );
});
