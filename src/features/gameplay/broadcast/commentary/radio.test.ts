import { createFreshGameState } from "@feat/gameplay/context/initialState";
import type { SimulationEvent } from "@feat/gameplay/context/simulationEvents";
import { Hit } from "@shared/constants/hitTypes";
import { getRngState } from "@shared/utils/rng";
import { expect, it } from "vitest";

import { buildCommentary } from "./plan";

function pitch(): SimulationEvent {
  const before = createFreshGameState(["ct_east", "ct_west"], ["Pilots", "Owls"]);
  before.lineupOrder = [["a"], ["d"]];
  before.rosterPitchers = [[], ["p"]];
  before.playerOverrides = [{ a: { nickname: "Anna Reyes" } }, { p: { nickname: "Joe Kind" } }];
  return {
    before,
    after: { ...before, balls: 1, pitchKey: 4 },
    outcome: { kind: "ball", pitchType: "fastball", swung: false },
    sequence: 1,
  };
}

const radio = (event: SimulationEvent) => buildCommentary([event], { speed: 700, style: "radio" })!;

it("gives radio listeners the opening matchup and the exact count while TV leaves space", () => {
  const event = pitch();
  expect(buildCommentary([event], { speed: 700 })).toBeNull();
  const plan = radio(event);
  expect(plan.call).toMatch(/one and oh/i);
  expect(plan.analysis).toMatch(/Joe Kind.*Anna Reyes/i);
  expect(buildCommentary([event], { speed: 150, style: "radio" })).toBeNull();
  expect(buildCommentary([event], { speed: 0, style: "radio" })).toBeNull();
});

it("describes previous appearances without inventing the order of two log types", () => {
  const event = pitch();
  event.before.playLog = [
    { team: 0, half: 0, inning: 1, batterNum: 1, playerId: "a", runs: 0, event: Hit.Double },
  ];
  event.before.outLog = [{ team: 0, batterNum: 1, playerId: "a" }];
  const seed = getRngState();
  const { analysis } = radio(event);
  expect(analysis).toMatch(/Anna Reyes.*one for two.*double/i);
  expect(analysis).not.toMatch(/last|previous/i);
  expect(getRngState()).toBe(seed);
});

it("reports the situation after an out, including runners in scoring position", () => {
  const event = pitch();
  const out: SimulationEvent = {
    ...event,
    outcome: { kind: "flyout", contact: "line" },
    after: { ...event.before, baseLayout: [1, 1, 0], outs: 1 },
  };
  expect(radio(out).analysis).toMatch(/one (?:out|away).*first and second/i);
});

it("keeps the count on two-strike fouls and identifies a new three-two count", () => {
  const event = pitch();
  const foul: SimulationEvent = {
    ...event,
    outcome: { kind: "foul", swung: true },
    before: { ...event.before, balls: 1, strikes: 2 },
    after: { ...event.after, balls: 1, strikes: 2 },
  };
  expect(radio(foul).call).toMatch(/foul.*one and two/i);
  expect(
    radio({ ...foul, before: { ...foul.before, balls: 3 }, after: { ...foul.after, balls: 3 } })
      .call,
  ).toMatch(/full count|three and two/i);
});

it("never displaces a final or a score change", () => {
  const event = pitch();
  expect(
    radio({
      ...event,
      before: { ...event.before, atBat: 1, inning: 9 },
      outcome: { kind: "home-run", contact: "deep" },
      after: { ...event.after, atBat: 1, inning: 9, score: [0, 1], gameOver: true },
    }).call,
  ).toMatch(/walk-off.*Owls/i);
});

it("names the lead runner in scoring position in the last half without implying a hit", () => {
  function bases(changes: Partial<SimulationEvent["before"]> = {}) {
    const event = pitch();
    const before: typeof event.before = {
      ...event.before,
      inning: 9,
      atBat: 1,
      score: [2, 2],
      outs: 2,
      pitchKey: 226,
      lineupOrder: [["a"], ["d", "r", "t"]],
      playerOverrides: [
        {},
        {
          d: { nickname: "Victor Alvarez" },
          r: { nickname: "Lance Kim" },
          t: { nickname: "Lee Hunt" },
        },
      ],
      outLog: [{ team: 1, batterNum: 1, playerId: "d" }],
      baseLayout: [1, 1, 0],
      baseRunnerIds: ["t", "r", null],
      ...changes,
    };
    return radio({ ...event, before, after: { ...before, balls: 1, pitchKey: 227 } }).analysis;
  }
  expect(bases()).toBe("Lance Kim is the winning run at second.");
  expect(bases({ inning: 11, baseLayout: [0, 1, 1], baseRunnerIds: [null, "r", "t"] })).toBe(
    "Lee Hunt is the winning run at third.",
  );
  for (const change of [
    { inning: 8 },
    { atBat: 0 },
    { outs: 1 },
    { score: [4, 2] },
    { baseLayout: [1, 0, 0] },
    { baseLayout: [1, 1, 1], baseRunnerIds: ["t", "r", null] },
  ] as Partial<SimulationEvent["before"]>[])
    expect(bases(change) ?? "").not.toContain("winning run");
});

it("expands spoken name suffixes while retaining accents in the official names", () => {
  const event = pitch();
  const playerOverrides = [
    { a: { nickname: "José Peña, Jr." } },
    { p: { nickname: "A. O’Neil III" } },
  ] as typeof event.before.playerOverrides;
  event.before.playerOverrides = playerOverrides;
  expect(radio(event).analysis).toMatch(/A\. O’Neil the Third.*José Peña Junior/);
  expect(playerOverrides[0].a.nickname).toBe("José Peña, Jr.");
});
