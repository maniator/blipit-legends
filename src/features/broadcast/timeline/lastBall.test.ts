import type { PlayEvent } from "@feat/gameplay/context/index";
import { expect, it, vi } from "vitest";

import { makeMatchupState, playGame } from "@test/helpers/broadcast";

import { buildPlayScript } from "./buildScript";

vi.setConfig({ testTimeout: 300_000 });

/** The last ball in the air of a game in the ninth, three runs for the home team, from as many games as it takes. */
const lastBall = (result: string, away: 3 | 5): PlayEvent => {
  const state = makeMatchupState();
  const late = {
    ...state,
    inning: 9,
    atBat: 1 as const,
    score: [away, 3] as [number, number],
    inningRuns: [[away], [3]] as [number[], number[]],
    baseLayout: [0, 0, 1] as [0 | 1, 0 | 1, 0 | 1],
    baseRunnerIds: [null, null, state.lineupOrder[1][8]] as [null, null, string],
  };
  for (let seed = 1; seed < 150; seed++) {
    const last = playGame(seed, late).events.at(-1)!;
    if (last.kind === "pitch" && last.endsGame && last.result === result) return last;
  }
  throw new Error(`no game ended on a ${result}`);
};

const sulks = (event: PlayEvent): boolean =>
  buildPlayScript(event, { stage: null, pacing: "realistic" })
    .actors.find(({ role }) => role === "batter")!
    .segments.some(({ motion }) => motion === "dejected");

it("lets the last out sink in, but not a fly ball that wins the game", () => {
  expect(sulks(lastBall("sacrifice_fly", 3))).toBe(false);
  expect(sulks(lastBall("fly_out", 5))).toBe(true);
});
