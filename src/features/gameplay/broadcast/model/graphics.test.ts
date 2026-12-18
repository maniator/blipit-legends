import type { State } from "@feat/gameplay/context/gameStateTypes";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { createPitcherLogEntry } from "@feat/gameplay/context/pitcherLog";
import type { SimulationEvent, SimulationOutcome } from "@feat/gameplay/context/simulationEvents";
import { Hit } from "@shared/constants/hitTypes";
import { expect, it } from "vitest";

import { selectBroadcastGraphic } from "./graphics";
import { playerOfGame } from "./graphicStats";
import { createBroadcastSnapshot } from "./snapshot";

const game = createFreshGameState(["ct_away", "ct_home"], ["Owls", "Bears"]);
game.lineupOrder = [["a", "b"], ["c"]];
game.rosterPitchers = [["x"], ["p", "q"]];
game.playerOverrides = [
  { a: { nickname: "Mina Jones" }, b: { nickname: "Ava Reed" } },
  { p: { nickname: "Pat Green" }, q: { nickname: "Kim Park" } },
];
const baseHit = {
  inning: 1,
  half: 0,
  batterNum: 1,
  playerId: "a",
  team: 0,
  event: Hit.Single,
  runs: 0,
} as const;

function fixture(
  outcome: SimulationOutcome,
  patch: { before?: Partial<State>; after?: Partial<State> } = {},
) {
  const before = { ...game, ...patch.before };
  const state = { ...before, pitchKey: before.pitchKey + 1, ...patch.after };
  const event: SimulationEvent = { sequence: 1, outcome, before, after: state };
  return { state, event, snapshot: createBroadcastSnapshot(state, [], event) };
}

it("keeps identities and statistics on the correct side of the visual reveal", () => {
  const pitchLog = {
    ...createPitcherLogEntry(1, "p", game),
    strikeoutsRecorded: 3,
    battersFaced: 11,
    walksAllowed: 2,
  };
  const data = fixture(
    { kind: "single", contact: "line", pitchType: "slider" },
    {
      before: {
        handednessByTeam: [{ a: "S", b: "R" }, { p: "R" }],
        playLog: [
          { ...baseHit, rbi: 2 },
          { ...baseHit, event: Hit.Walk },
        ],
        outLog: [{ team: 0, batterNum: 1, playerId: "a" }],
        pitcherPitchCount: [0, 42],
        pitcherGameLog: [[], [pitchLog]],
      },
      after: { playLog: [baseHit, baseHit], batterIndex: [1, 0], pitcherPitchCount: [0, 43] },
    },
  );
  const waiting = selectBroadcastGraphic({ ...data, reveal: false });
  expect(waiting).toMatchObject({ kind: "matchup", team: 0 });
  expect(waiting.title).toBe("Bats L · 1 for 2 · 1 BB · 2 RBI");
  expect(waiting.summary).toBe("1 single");
  expect(waiting.detail).toBe("Throws R · 3 K · 2 BB");
  const result = selectBroadcastGraphic({ ...data, reveal: true });
  expect(result).toMatchObject({ kind: "play", title: "Single", team: 0 });
  expect(result.detail).toMatch(/Mina Jones.*Slider/);
  expect(JSON.stringify(result)).not.toMatch(/mph|Ava Reed|ct_/i);
});

it("summarizes prior batter results without guessing the order of separate logs", () => {
  const out = { team: 0, batterNum: 1, playerId: "a" } as const;
  const data = fixture(
    { kind: "called-strike", swung: false },
    {
      before: {
        playLog: [
          { ...baseHit, event: Hit.Homerun },
          { ...baseHit, event: Hit.Double },
          { ...baseHit, event: Hit.Double },
          { ...baseHit, playerId: "b" },
          { ...baseHit, team: 1 },
        ],
        outLog: [out, { ...out, isSacFly: true }],
        strikeoutLog: [out],
      },
    },
  );
  expect(selectBroadcastGraphic({ ...data, reveal: false }).summary).toBe(
    "1 HR · 2 doubles · 1 K · 1 SF",
  );
});

it("counts hits from the completed half only, then both teams at FINAL", () => {
  const out = { kind: "groundout", contact: "ground" } as const;
  const playLog: State["playLog"] = [
    baseHit,
    { ...baseHit, inning: 2, event: Hit.Walk },
    { ...baseHit, inning: 2, event: Hit.Homerun },
    { ...baseHit, team: 1, half: 1, playerId: "c" },
  ];
  const mid = fixture(out, {
    before: { inning: 2, outs: 2 },
    after: { atBat: 1, inningRuns: [[0, 2], []], playLog },
  });
  expect(selectBroadcastGraphic({ ...mid, reveal: false }).summary).toBeUndefined();
  expect(selectBroadcastGraphic(mid).summary).toBe("2 R · 1 H");
  const final = fixture(out, {
    before: { atBat: 1, inning: 9, score: [2, 0], playLog },
    after: { gameOver: true },
  });
  expect(selectBroadcastGraphic(final).summary).toBe("Hits · Away 2 · Home 1");
  expect(selectBroadcastGraphic({ ...final, event: null }).summary).toBe("Hits · Away 2 · Home 1");
});

it("hides stale calls on restore, including events with the same pitch key", () => {
  const data = fixture({ kind: "double", contact: "line" });
  const restored = createBroadcastSnapshot(data.state);
  expect(selectBroadcastGraphic({ ...data, snapshot: restored }).kind).toBe("matchup");
  expect(selectBroadcastGraphic({ ...data, event: null }).kind).toBe("matchup");
  expect(selectBroadcastGraphic({ ...data, event: { ...data.event, sequence: 2 } }).kind).toBe(
    "matchup",
  );
});

it("identifies the incoming pitcher from the actual substitution", () => {
  const data = fixture(
    { kind: "substitution", substitution: "pitcher", team: 1, playerInId: "q", playerOutId: "p" },
    { after: { activePitcherIdx: [0, 1] } },
  );
  const result = selectBroadcastGraphic(data);
  expect(result).toMatchObject({ kind: "substitution", team: 1, title: "Kim Park" });
  expect(result.detail).toContain("Pat Green");
});

it("uses the pre-play inning even when the state rolls over to extras", () => {
  const data = fixture(
    { kind: "strikeout", swung: true },
    {
      before: { atBat: 1, inning: 9, outs: 2 },
      after: { atBat: 0, inning: 10, outs: 0, baseLayout: [0, 1, 0] },
    },
  );
  const result = selectBroadcastGraphic(data);
  expect(result).toMatchObject({ kind: "inning", label: "End 9" });
  expect(result.title).toMatch(/strikeout/i);
  expect(result.detail).toMatch(/Owls.*2nd/);
});

it("reports the winning play without leaking a final score, including a restored FINAL", () => {
  const data = fixture(
    { kind: "home-run", contact: "deep" },
    { before: { atBat: 1, inning: 11, score: [2, 2] }, after: { gameOver: true, score: [2, 4] } },
  );
  expect(selectBroadcastGraphic({ ...data, reveal: false }).kind).toBe("matchup");
  const result = selectBroadcastGraphic(data);
  expect(result).toMatchObject({ kind: "final", team: 1, title: "Bears win" });
  expect(result.label).toMatch(/walk-off/i);
  expect(result.detail).toMatch(/4.*2/);
  const restored = selectBroadcastGraphic({ ...data, event: null });
  expect(restored.label).toBe("Final");
});

it("shows the stretch only after the final out at the middle of the seventh", () => {
  const data = fixture(
    { kind: "groundout", contact: "ground" },
    { before: { inning: 7, outs: 2 }, after: { atBat: 1, outs: 0 } },
  );
  const phase = { kind: "changeover", phase: "stretch", progress: 0.5 } as const;
  expect(selectBroadcastGraphic({ ...data, phase, reveal: false }).kind).toBe("matchup");
  expect(selectBroadcastGraphic({ ...data, phase }).title).toBe("Seventh-inning stretch");
  expect(selectBroadcastGraphic({ ...data, phase: { ...phase, phase: "entering" } }).kind).toBe(
    "matchup",
  );
  expect(selectBroadcastGraphic({ ...data, phase, event: null }).kind).toBe("matchup");
});

it("highlights recorded batting or pitching contributions for the winning side after the celebration", () => {
  const final = fixture(
    { kind: "strikeout", swung: true },
    {
      before: { inning: 9, atBat: 1, outs: 2, score: [2, 0] },
      after: { gameOver: true, playLog: [{ ...baseHit, event: Hit.Homerun, rbi: 2 }] },
    },
  );
  const phase = { kind: "postgame", phase: "handshake", progress: 0 } as const;
  expect(selectBroadcastGraphic({ ...final, phase, reveal: false }).kind).toBe("matchup");
  expect(selectBroadcastGraphic({ ...final, phase })).toMatchObject({
    label: "Player of the game",
    title: "Mina Jones",
    detail: "1 for 1 · 1 HR · 2 RBI",
  });
  const log = {
    ...createPitcherLogEntry(1, "p", game),
    outsPitched: 23,
    strikeoutsRecorded: 8,
    runsAllowed: 1,
  };
  const home = fixture(
    { kind: "flyout", contact: "fly" },
    {
      before: { inning: 9, outs: 2, score: [1, 4] },
      after: { gameOver: true, pitcherGameLog: [[], [log]] },
    },
  );
  expect(selectBroadcastGraphic({ ...home, phase })).toMatchObject({
    title: "Pat Green",
    detail: "7.2 IP · 8 K · 1 R",
  });
  expect(selectBroadcastGraphic({ ...home, phase, event: null }).title).toBe("Bears win");
});

it("counts runner outs in a complete game and avoids guessing which reliever earned them", () => {
  const starter = {
    ...createPitcherLogEntry(0, "x", game),
    outsPitched: 26,
    strikeoutsRecorded: 6,
    runsAllowed: 1,
  };
  const final: State = {
    ...game,
    gameOver: true,
    score: [2, 1],
    inning: 10,
    atBat: 0,
    playerOverrides: [{ x: { nickname: "Nick Wynn" } }, {}],
    pitcherGameLog: [[starter], []],
  };
  expect(playerOfGame(final, 0)?.line).toBe("9.0 IP · 6 K · 1 R");
  expect(starter.outsPitched).toBe(26);
  const relief = {
    ...starter,
    pitcherId: "relief",
    inningEntered: 9,
    outsPitched: 3,
    strikeoutsRecorded: 0,
  };
  expect(
    playerOfGame({ ...final, pitcherGameLog: [[{ ...starter, outsPitched: 23 }, relief], []] }, 0)
      ?.line,
  ).toBe("0 BB · 6 K · 1 R");
  const extra: State = {
    ...game,
    gameOver: true,
    score: [2, 3],
    inning: 11,
    atBat: 1,
    pitcherGameLog: [[], [{ ...starter, pitcherId: "p", teamIdx: 1, outsPitched: 32 }]],
  };
  expect(playerOfGame(extra, 1)?.line).toBe("11.0 IP · 6 K · 1 R");
});

it.each<[SimulationOutcome, string]>([
  [{ kind: "ball", swung: false }, "Ball"],
  [{ kind: "called-strike", swung: false }, "Called strike"],
  [{ kind: "swinging-strike", swung: true }, "Swinging strike"],
  [{ kind: "foul", swung: true }, "Foul ball"],
  [{ kind: "walk", intentional: false }, "Walk"],
  [{ kind: "walk", intentional: true }, "Intentional walk"],
  [{ kind: "double", contact: "line" }, "Double"],
  [{ kind: "triple", contact: "deep" }, "Triple"],
  [{ kind: "single", contact: "ground", bunt: true }, "Bunt single"],
  [{ kind: "groundout", contact: "ground" }, "Groundout"],
  [{ kind: "flyout", contact: "line" }, "Lineout"],
  [{ kind: "flyout", contact: "fly" }, "Flyout"],
  [{ kind: "flyout", contact: "pop" }, "Popout"],
  [{ kind: "fielder-choice", contact: "ground" }, "Fielder’s choice"],
  [{ kind: "caught-stealing", targetBase: 2 }, "Caught stealing 2nd"],
  [{ kind: "shift", shifted: false }, "Standard defense"],
  [{ kind: "strikeout", swung: false }, "Strikeout looking"],
  [{ kind: "double-play", contact: "ground" }, "Double play"],
  [{ kind: "groundout", contact: "ground", sacrificeBunt: true }, "Sacrifice bunt"],
  [{ kind: "caught-stealing", targetBase: 3 }, "Caught stealing 3rd"],
  [{ kind: "steal", targetBase: 2 }, "Stolen base · 2nd"],
  [{ kind: "shift", shifted: true }, "Defensive shift"],
])("labels %j directly from the simulation", (outcome, title) => {
  const result = selectBroadcastGraphic(fixture(outcome));
  expect(result.title).toBe(title);
});

it("separates a grand slam from a sacrifice fly and never guesses a pitch speed", () => {
  const slam = fixture(
    { kind: "home-run", contact: "deep" },
    { before: { baseLayout: [1, 1, 1] }, after: { score: [4, 0] } },
  );
  expect(selectBroadcastGraphic(slam).title).toBe("Grand slam");
  const sac = fixture(
    { kind: "flyout", contact: "fly" },
    {
      after: { score: [1, 0], outLog: [{ team: 0, playerId: "a", batterNum: 1, isSacFly: true }] },
    },
  );
  expect(selectBroadcastGraphic(sac).title).toBe("Sacrifice fly");
});

it.each(["steal", "caught-stealing"] as const)(
  "explains an unchanged pitch total after a %s but never before the ruling",
  (kind) => {
    const outcome = { kind, targetBase: 2 } as const;
    const before: Partial<State> = {
      baseLayout: [1, 0, 0],
      baseRunnerIds: ["b", null, null],
      pitcherPitchCount: [0, 93],
    };
    const attempt = fixture(outcome, { before });
    expect(selectBroadcastGraphic({ ...attempt, reveal: false }).summary).not.toBe(
      "Pitch count unchanged",
    );
    expect(selectBroadcastGraphic(attempt)).toMatchObject({
      detail: "Ava Reed",
      summary: "Pitch count unchanged",
    });
    const counted = fixture(outcome, { before, after: { pitcherPitchCount: [0, 94] } });
    expect(selectBroadcastGraphic(counted).summary).toBeUndefined();
  },
);

it("uses the actual runner on a steal and keeps anonymous runners anonymous", () => {
  const attempt = { kind: "steal", targetBase: 3 } as const;
  const data = fixture(attempt, {
    before: { baseLayout: [0, 1, 0], baseRunnerIds: [null, "b", null] },
  });
  expect(selectBroadcastGraphic(data)).toMatchObject({
    title: "Stolen base · 3rd",
    detail: "Ava Reed",
  });
  const legacy = fixture(attempt, {
    before: { baseLayout: [0, 1, 0], teamLabels: ["ct_away", "ct_home"] },
  });
  expect(selectBroadcastGraphic(legacy).detail).toBe("Visitors");
});

it("resolves lineup changes outside the current batter slot without displaying IDs", () => {
  const change = fixture({
    kind: "substitution",
    substitution: "batter",
    team: 0,
    playerInId: "b",
    playerOutId: "old-id",
  });
  expect(selectBroadcastGraphic(change)).toMatchObject({
    label: "Lineup change",
    title: "Ava Reed",
    detail: "Replaces Player",
  });
});

it("distinguishes the middle of an inning from a final out", () => {
  const out = { kind: "groundout", contact: "ground" } as const;
  const mid = fixture(out, { after: { atBat: 1 } });
  expect(selectBroadcastGraphic(mid)).toMatchObject({ label: "Mid 1", detail: "Bears due up" });
  const final = fixture(out, {
    before: { atBat: 1, inning: 9, score: [3, 1] },
    after: { gameOver: true },
  });
  expect(selectBroadcastGraphic(final)).toMatchObject({
    kind: "final",
    title: "Owls win",
    team: 0,
    label: "Final",
  });
});

it("shows the projected matchup without fabricating absent legacy statistics", () => {
  const data = fixture(
    { kind: "ball", swung: false },
    { before: { handednessByTeam: [{ a: "S" }, { p: "L" }] } },
  );
  const legacy = {
    ...data.state,
    playLog: undefined,
    strikeoutLog: undefined,
    outLog: undefined,
    pitcherGameLog: undefined,
  } as unknown as State;
  const matchup = selectBroadcastGraphic({ ...data, state: legacy, event: null });
  expect(matchup).toMatchObject({ title: "Bats R", detail: "Throws L" });
  expect(matchup.summary).toBeUndefined();
  const restoredFinal = selectBroadcastGraphic({
    snapshot: { ...data.snapshot, gameOver: true },
    state: legacy,
  });
  expect(restoredFinal.summary).toBeUndefined();
  const oldLog = { ...createPitcherLogEntry(1, "q", game), battersFaced: 5, strikeoutsRecorded: 4 };
  const state: State = { ...data.state, pitcherGameLog: [[], [oldLog]] };
  expect(selectBroadcastGraphic({ ...data, state, event: null }).detail).toBe("Throws L");
});
