import type { State } from "@feat/gameplay/context/gameStateTypes";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import type { SimulationOutcome } from "@feat/gameplay/context/simulationEvents";
import { expect, it } from "vitest";

import { buildCommentary } from "./plan";

const current = createFreshGameState(["ct_away", "ct_home"]);
current.playerOverrides = [{ a: { nickname: "Bea Jones" }, b: { nickname: "Jay Gray" } }, {}];
current.lineupOrder = [["a"], []];

function call(outcome: SimulationOutcome, after: Partial<State> = {}, before: Partial<State> = {}) {
  const first = { ...current, ...before };
  return buildCommentary(
    [{ sequence: 1, before: first, after: { ...first, pitchKey: 1, ...after }, outcome }],
    { speed: 1200 },
  )!;
}

it.each<[SimulationOutcome, RegExp]>([
  [{ kind: "groundout", contact: "ground", bunt: true, sacrificeBunt: true }, /sacrifice bunt/i],
  [{ kind: "groundout", contact: "ground" }, /ground/i],
  [{ kind: "flyout", contact: "pop", bunt: true }, /pops up the bunt/i],
  [{ kind: "flyout", contact: "pop" }, /pop/i],
  [{ kind: "flyout", contact: "deep" }, /deep fly/i],
  [{ kind: "single", contact: "ground", bunt: true }, /beats out the bunt/i],
  [{ kind: "fielder-choice", contact: "ground", forceBase: 3 }, /third.*fielder's choice/i],
  [{ kind: "fielder-choice", contact: "ground" }, /fielder's choice/i],
  [{ kind: "double", contact: "deep" }, /double/i],
  [{ kind: "triple", contact: "deep" }, /triple|three-base hit/i],
  [{ kind: "walk", intentional: true }, /intentional walk/i],
  [{ kind: "walk", intentional: false }, /walk|ball four/i],
  [{ kind: "strikeout", swung: true }, /strike three/i],
  [{ kind: "swinging-strike", swung: true }, /swing/i],
  [{ kind: "foul", swung: true }, /foul/i],
  [{ kind: "shift", shifted: false }, /usual alignment/i],
  [
    { kind: "substitution", team: 0, substitution: "batter", playerInId: "b", playerOutId: "a" },
    /Jay Gray replaces Bea Jones/i,
  ],
  [
    {
      kind: "substitution",
      team: 0,
      substitution: "pitcher",
      playerInId: "unknown",
      playerOutId: "missing",
    },
    /pitching change/i,
  ],
])("announces the known outcome %j", (outcome, expected) => {
  const text = call(outcome).call;
  expect(text).toMatch(expected);
  expect(text).not.toMatch(/ct_|undefined|unknown|missing/i);
});

it("uses the base runner who broke for the target, with a safe fallback for legacy saves", () => {
  const before: Partial<State> = { baseRunnerIds: ["b", null, null], baseLayout: [1, 0, 0] };
  const stolen = call({ kind: "steal", targetBase: 2 }, { baseLayout: [0, 1, 0] }, before);
  expect(stolen.call).toBe("Jay Gray steals second!");
  expect(stolen.analysis).toMatch(/single/i);
  const caught = call(
    { kind: "caught-stealing", targetBase: 3 },
    { outs: 2 },
    { outs: 1, baseLayout: [0, 1, 0] },
  );
  expect(caught.call).toBe("The runner is caught stealing third!");
});

it("describes two in scoring position and reads a city label without guessing its plurality", () => {
  const bases: State["baseLayout"] = [0, 1, 1];
  const situation = { baseLayout: bases, outs: 1 };
  const out = call({ kind: "groundout", contact: "ground" }, { outs: 2 }, situation);
  expect(out.analysis).toMatch(/single could bring them both home/i);
  const hr = call(
    { kind: "home-run", contact: "deep" },
    { score: [3, 0] },
    { ...situation, teamLabels: ["Lakewood", "Riverside"] },
  );
  expect(hr.analysis).toMatch(/puts Lakewood in the lead, three to nothing/i);
});

it("uses a recorded sacrifice, score delta and outs rather than guessing on any fly", () => {
  const out = { team: 0, batterNum: 1, playerId: "a", isSacFly: true } as const;
  const fly = { kind: "flyout", contact: "fly" } as const;
  expect(call(fly, { score: [1, 0], outLog: [out] }).call).toMatch(/sacrifice fly/i);
  expect(call(fly, { outLog: [out] }, { outLog: [out] }).call).not.toMatch(/sacrifice fly/i);
  expect(call(fly, { outs: 2 }, { baseLayout: [0, 1, 0], outs: 1 }).analysis).toMatch(/two away/i);
});

it("only names the tying, winning or go-ahead run when the score allows it", () => {
  const double = { kind: "double", contact: "deep" } as const;
  const after: Partial<State> = { baseLayout: [0, 1, 0] };
  expect(call(double, after, { inning: 8, score: [0, 1] }).analysis).toMatch(/tying run.*second/i);
  expect(call(double, after, { inning: 9, atBat: 1 }).analysis).toMatch(/winning run.*second/i);
  expect(call(double, after, { inning: 9, atBat: 0 }).analysis).toMatch(/go-ahead run.*second/i);
  expect(call(double, after, { inning: 8, score: [0, 2] }).analysis).not.toMatch(/tying/i);
});

it("reports one out away, bases loaded and pitching workload at the actual threshold", () => {
  const out = { kind: "groundout", contact: "ground" } as const;
  expect(call(out, { outs: 2 }, { inning: 9, score: [4, 3], atBat: 1, outs: 1 }).analysis).toMatch(
    /one out away/i,
  );
  expect(
    call({ kind: "walk", intentional: false }, { baseLayout: [1, 1, 1] }, { baseLayout: [1, 1, 0] })
      .analysis,
  ).toMatch(/bases loaded/i);
  const pitch = { kind: "ball", swung: false } as const;
  expect(
    call(pitch, { pitcherPitchCount: [11, 100], balls: 1 }, { pitcherPitchCount: [11, 99] })
      .analysis,
  ).toMatch(/100 pitches/i);
});

it("states how many runs scored without crediting an RBI on a fielder's choice", () => {
  const hit = call(
    { kind: "double", contact: "deep" },
    { score: [2, 1] },
    { score: [0, 1], baseLayout: [0, 1, 1] },
  );
  expect(hit.call).toMatch(/two.*score/i);
  const choice = call(
    { kind: "fielder-choice", contact: "ground", forceBase: 2 },
    { score: [1, 0] },
    { baseLayout: [1, 1, 1] },
  );
  expect(choice.call).toMatch(/run.*score/i);
  expect(choice.call).not.toMatch(/RBI/i);
});
