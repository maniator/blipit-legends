import { createFreshGameState } from "@feat/gameplay/context/initialState";
import type { SimulationEvent } from "@feat/gameplay/context/simulationEvents";
import { expect, it } from "vitest";

import { buildCommentary } from "./plan";

const game = createFreshGameState(["a", "b"], ["Lakewood", "Riverside"]);

function wrap(
  inning: number,
  atBat: 0 | 1,
  score: [number, number],
  { directedBreak = true, scoredEarlier = false } = {},
) {
  const before = {
    ...game,
    inning,
    atBat,
    score,
    outs: 2,
    inningRuns: structuredClone(game.inningRuns),
  };
  if (scoredEarlier) before.inningRuns[atBat][inning - 1] = 1;
  const event: SimulationEvent = {
    sequence: 1,
    before,
    outcome: { kind: "groundout", contact: "ground" },
    after: { ...before, inning: inning + atBat, atBat: atBat ? 0 : 1, outs: 0, pitchKey: 1 },
  };
  return buildCommentary([event], { speed: 6500, directedBreak, recorded: true })!;
}

it("lets the director mark quiet top halves and varies the scoreless full innings", () => {
  const updates = new Set<string>();
  for (const inning of [1, 2, 3]) {
    const top = wrap(inning, 0, [0, 0]);
    expect(top.call).toBeTruthy();
    expect(top.analysis).toBeUndefined();
    expect(top.delayMs).toBe(wrap(inning, 0, [0, 0], { directedBreak: false }).delayMs);
    const bottom = wrap(inning, 1, [0, 0]);
    expect(bottom.analysis).toMatch(/score|run|board/i);
    expect(bottom.analysis).not.toMatch(/middle|end of/i);
    updates.add(bottom.analysis!);
  }
  expect(updates.size).toBe(3);
});

it("gives the scoring call and the stretch space, varying the remaining Lakewood updates", () => {
  const lines = [
    wrap(4, 0, [1, 0], { scoredEarlier: true }),
    wrap(5, 0, [2, 1], { scoredEarlier: true }),
    wrap(5, 1, [2, 1]),
    wrap(6, 0, [2, 1]),
    wrap(6, 1, [2, 1]),
    wrap(7, 0, [2, 1]),
    wrap(7, 1, [2, 1]),
    wrap(8, 0, [2, 1]),
  ].map((plan) => plan.analysis);
  expect(lines[0]).toBeUndefined();
  expect(lines[1]).toBeUndefined();
  expect(lines[5]).toBeUndefined();
  const spoken = lines.filter(Boolean);
  expect(new Set(spoken).size).toBe(5);
  for (const line of spoken) {
    expect(line).toContain("Lakewood");
    expect(line).toContain("two to one");
    expect(line).not.toMatch(/on top|middle|end of/i);
  }
});

it("keeps the completed half in Classic and reports the actual leader in either presentation", () => {
  const classic = { directedBreak: false };
  expect(wrap(1, 0, [0, 0], classic).analysis).toMatch(/^Middle of the first\./);
  const end = wrap(5, 1, [0, 3], { ...classic, scoredEarlier: true }).analysis;
  expect(end).toMatch(/^End of the fifth\./);
  expect(end).toContain("Riverside");
  expect(end).toContain("three to nothing");
  expect(wrap(8, 0, [1, 2]).analysis).toContain("Riverside");
  expect(wrap(7, 0, [2, 2]).analysis).toBe("We're tied at two.");
  expect(wrap(8, 1, [2, 2]).analysis).toBe("We're tied at two.");
  expect(wrap(9, 0, [3, 2], { scoredEarlier: true }).analysis).toContain("three to two");
});
