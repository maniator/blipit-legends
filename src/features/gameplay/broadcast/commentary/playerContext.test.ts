import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { createPitcherLogEntry } from "@feat/gameplay/context/pitcherLog";
import type { SimulationEvent, SimulationOutcome } from "@feat/gameplay/context/simulationEvents";
import { Hit } from "@shared/constants/hitTypes";
import { expect, it } from "vitest";

import type { TeamWithRoster } from "@storage/types";

import { analysisLine } from "./analyst";
import { playByPlay } from "./calls";
import { commentaryFacts } from "./facts";
import type { CommentaryHistory } from "./history";
import { namedPlayer, rosterNumber } from "./identity";
import { spokenAverage } from "./playerContext";
import { matchup } from "./radio";

const base = createFreshGameState(["east", "west"], ["Pilots", "Owls"]);
base.lineupOrder = [["a", "b"], ["d"]];
base.lineupPositions = [["SS", "2B"], ["C"]];
base.rosterPitchers = [[], ["p", "r"]];
base.rosterBench = [["c"], []];
base.playerOverrides = [
  { a: { nickname: "Ana Reyes", position: "LF" }, c: { nickname: "Mia Bell" } },
  { d: { nickname: "Alex West" }, p: { nickname: "Joe Sharp" }, r: { nickname: "Lee Jones" } },
];
const rosters = [
  { id: "east", roster: { lineup: [{ id: "a", name: "Old label", jerseyNumber: 0 }] } },
  { id: "west", roster: { lineup: [], pitchers: [{ id: "r", jerseyNumber: 48 }] } },
] as unknown as TeamWithRoster[];
const pitch: SimulationOutcome = { kind: "ball", swung: false };
const change: SimulationOutcome = {
  kind: "substitution",
  team: 1,
  substitution: "pitcher",
  playerInId: "r",
  playerOutId: "p",
};
const previous = { gamesPlayed: 9, atBats: 35, hits: 10, homers: 3, rbi: 7, walks: 6 };
const history: CommentaryHistory = {
  gameId: base.gameInstanceId!,
  batting: new Map([
    ["a", previous],
    ["c", { ...previous, hits: 12 }],
  ]),
  pitching: new Map([
    [
      "r",
      {
        gamesPlayed: 4,
        outsPitched: 15,
        earnedRuns: 1,
        strikeoutsRecorded: 6,
        walksAllowed: 2,
        saves: 1,
      },
    ],
  ]),
};
function context(
  before: Partial<typeof base> = {},
  career?: CommentaryHistory,
  outcome: SimulationOutcome = pitch,
  after: Partial<typeof base> = {},
) {
  const initial = { ...base, ...before };
  const event: SimulationEvent = {
    sequence: 1,
    before: initial,
    after: { ...initial, pitchKey: 17, ...after },
    outcome,
  };
  return commentaryFacts(event, { speed: 700, rosters, history: career });
}

it("introduces the assigned shortstop and official jersey zero, never the natural position or slot", () => {
  const call = matchup(context());
  expect(call).toMatch(/Joe Sharp.*Ana Reyes/);
  expect(call).toMatch(/shortstop/i);
  expect(call).toMatch(/number 0\b/);
  expect(call).not.toMatch(/left field|number 1\b|Old label/i);
  for (const invalid of [null, undefined, -1, 12.5, 100, NaN])
    expect(rosterNumber(invalid)).toBeUndefined();
});

it("varies later introductions while keeping the verified card short enough to finish", () => {
  const lines = Array.from({ length: 6 }, (_, i) =>
    matchup(context({ pitchKey: i + 15 }, undefined, pitch, { pitchKey: i + 16 })),
  );
  expect(new Set(lines).size).toBe(3);
  for (const line of lines) {
    expect(line).toContain("Ana Reyes");
    expect(line).toMatch(/shortstop/i);
    expect(line).toContain("number 0");
    expect(line).not.toMatch(/Joe Sharp faces|number five|Old label/);
  }
});

it("follows the PA with the actual situation or a verified line rather than a second lineup card", () => {
  const first = matchup(context({}, undefined, pitch, { balls: 1 }), true);
  expect(first).toContain("Ana Reyes");
  expect(first).not.toMatch(/shortstop|number|first base|run/i);
  expect(matchup(context({ baseLayout: [true, false, false], outs: 1 }), true)).toMatch(
    /ground ball/i,
  );
  expect(matchup(context({ baseLayout: [true, false, false], outs: 2 }), true)).not.toMatch(
    /ground ball/i,
  );
  const scoring = context({ baseLayout: [false, true, false], outs: 2 });
  expect(matchup(scoring, true)).toMatch(/run/i);
  expect(matchup(context({}, history), true)).toBe(matchup(context({}, history)));
});

it("uses broadcast pronunciation for a real average and avoids impossible lines", () => {
  expect(spokenAverage(10, 35)).toBe("two eighty-six");
  expect(spokenAverage(3, 10)).toBe("three hundred");
  expect(spokenAverage(61, 200)).toBe("three oh five");
  expect(spokenAverage(1, 16)).toBe("oh sixty-three");
  expect(spokenAverage(2, 2)).toBe("a thousand");
  for (const [hits, bats] of [
    [0, 0],
    [0, 20],
    [3, 2],
    [NaN, 17],
    [7, -7],
  ])
    expect(spokenAverage(hits, bats)).toBeUndefined();
});

it("says last time up only when every appearance is in one chronological log", () => {
  const first = {
    team: 0,
    half: 0,
    inning: 1,
    playerId: "a",
    batterNum: 1,
    event: Hit.Single,
    runs: 0,
  } as const;
  const second = { ...first, inning: 3, event: Hit.Double };
  const state = {
    playLog: [first, second, { ...first, playerId: "b", inning: 3 }],
    batterPlateAppearances: [{ a: 2 }, {}] as typeof base.batterPlateAppearances,
  };
  expect(matchup(context(state))).toMatch(/Ana Reyes doubled last time up/i);
  expect(matchup(context({ ...state, batterPlateAppearances: [{}, {}] }))).not.toMatch(
    /last time up/i,
  );
  expect(matchup(context({ ...state, batterPlateAppearances: [{ a: 3 }, {}] }))).not.toMatch(
    /last time up/i,
  );
  const mixed = { ...state, outLog: [{ team: 0, batterNum: 1, playerId: "a" } as const] };
  expect(matchup(context(mixed))).toMatch(/two for three/i);
  expect(matchup(context(mixed))).not.toMatch(/last time up/i);
});

it("selects a pregame average and power or actual runs batted in with a runner in scoring position", () => {
  const stats = matchup(context({}, history));
  expect(stats).toMatch(/Ana Reyes.*two eighty-six.*three (?:homers|home runs)/i);
  expect(matchup(context({ baseLayout: [0, 1, 0] }, history))).toMatch(/Ana Reyes.*seven runs/i);
  expect(matchup(context({}, { ...history, gameId: "other" }))).not.toMatch(/eighty-six|homers/);
});

it("gives precedence to an actual sacrifice or walk without inventing an at-bat or its order", () => {
  const out = { team: 0, batterNum: 1, playerId: "a", isSacFly: true, rbi: 1 } as const;
  const next = matchup(context({ outLog: [out] }, history));
  expect(next).toMatch(/Ana Reyes.*sacrifice fly/i);
  expect(next).not.toMatch(/for zero|last|previous|homers/i);
  const hit = {
    inning: 1,
    half: 0,
    team: 0,
    batterNum: 1,
    playerId: "a",
    runs: 0,
    event: Hit.Walk,
  } as const;
  expect(matchup(context({ playLog: [hit] }, history))).toMatch(/Ana Reyes.*walk/i);
});

it("describes a reliever with actual prior appearances and the current matchup", () => {
  const facts = context({ handednessByTeam: [{ a: "S" }, { r: "L" }] }, history, change, {
    activePitcherIdx: [0, 1],
  });
  expect(playByPlay(facts)).toMatch(/Lee Jones/);
  expect(playByPlay(facts)).toMatch(/number 48/i);
  expect(playByPlay(facts)).toMatch(/left.hand/i);
  expect(analysisLine(facts)).toMatch(/six strikeouts.*four.*(?:appearance|game|outing)/i);
  expect(analysisLine(facts)).toMatch(/Ana Reyes/);
});

it("uses the real traffic or outgoing workload when no previous pitching data exists", () => {
  const inherited = context({ baseLayout: [0, 1, 1], outs: 1 }, undefined, change, {
    activePitcherIdx: [0, 1],
  });
  expect(analysisLine(inherited)).toMatch(/second and third|two in scoring position/i);
  expect(playByPlay(inherited)).not.toMatch(/left.hand|right.hand/i);
  const old = { ...createPitcherLogEntry(1, "p", base), pitchesThrown: 82, strikeoutsRecorded: 6 };
  expect(
    analysisLine(
      context({ pitcherGameLog: [[], [old]] }, undefined, change, { activePitcherIdx: [0, 1] }),
    ),
  ).toMatch(/Joe Sharp.*82 pitches/i);
  expect(
    analysisLine(
      context({ pitcherGameLog: [[], [{ ...old, pitcherId: "r" }]] }, undefined, change, {
        activePitcherIdx: [0, 1],
      }),
    ),
  ).not.toMatch(/82 pitches/i);
});

it("does not give a pinch hitter the retired player's stats or former defensive position", () => {
  const pinch = {
    ...change,
    team: 0,
    substitution: "batter",
    playerInId: "c",
    playerOutId: "a",
  } as const;
  const facts = context({}, history, pinch, { lineupOrder: [["c", "b"], ["d"]] });
  expect(analysisLine(facts)).toMatch(/three forty-three/i);
  expect(analysisLine(facts)).not.toMatch(/two eighty-six|shortstop/);
  const defense = context({ atBat: 1 }, undefined, pinch, { lineupOrder: [["c", "b"], ["d"]] });
  expect(playByPlay(defense)).toMatch(/Mia Bell.*shortstop/i);
});

it("gives the starter one early career note, never a predecessor's pitching line", () => {
  const starter = createPitcherLogEntry(1, "p", base);
  const prior = { ...history, pitching: new Map([["p", history.pitching.get("r")!]]) };
  const after = { pitcherPitchCount: [0, 2] as [number, number] };
  const before = { pitcherPitchCount: [0, 1] as [number, number], balls: 1 };
  const first = context({ ...before, pitcherGameLog: [[], [starter]] }, prior, pitch, after);
  expect(analysisLine(first)).toMatch(/Joe Sharp.*six strikeouts.*two walks/i);
  const wrong = context(
    { ...before, pitcherGameLog: [[], [{ ...starter, pitcherId: "other" }]] },
    prior,
    pitch,
    after,
  );
  expect(analysisLine(wrong)).toBeUndefined();
  expect(
    analysisLine(
      context({ ...before, pitcherGameLog: [[], [starter]] }, prior, pitch, {
        pitcherPitchCount: [0, 3],
      }),
    ),
  ).toBeUndefined();
});

it("uses save totals only with late leads and identifies actual inherited runners", () => {
  const late = context({ inning: 8, score: [1, 3] }, history, change, { activePitcherIdx: [0, 1] });
  expect(analysisLine(late)).toMatch(/one save in four prior outings/i);
  const loaded = context(
    { inning: 8, score: [1, 3], outs: 2, baseLayout: [1, 1, 1] },
    undefined,
    change,
    { activePitcherIdx: [0, 1] },
  );
  expect(analysisLine(loaded)).toMatch(/bases loaded, two away/i);
  const wrong = context({ inning: 8, score: [1, 3] }, history, change, {
    activePitcherIdx: [0, 0],
  });
  expect(analysisLine(wrong)).toBeUndefined();
});

it("omits generic identifiers instead of inventing a matchup", () => {
  for (const name of [
    "Away Player 2",
    "Unknown Player",
    "Starting Pitcher",
    "Third Baseman",
    "Batter 3",
    "x",
  ])
    expect(namedPlayer(name, "x")).toBeUndefined();
  const next = matchup(
    context({
      lineupOrder: [[], []],
      rosterPitchers: [[], []],
      playerOverrides: [{}, {}],
      inning: 4,
    }),
  );
  expect(next).toMatch(/fourth/i);
  expect(next).not.toMatch(/the batter|the pitcher|unknown|player [0-9]/i);
});
