/** `applyPlay` writes a decided play into the game. Every play here is made by hand. */
import { Hit } from "@shared/constants/hitTypes";
import { describe, expect, it } from "vitest";

import { makeFielder, makePlay } from "@test/helpers/ballInPlay";
import { makeLogs, makeState } from "@test/testHelpers";

import type { PlayResult } from "./ballInPlay";
import type { State } from "./gameStateTypes";
import { applyPlay } from "./hitBall";
import { createPitcherLogEntry } from "./pitcherLog";

const LINEUP = ["b1", "b2", "b3", "b4", "b5", "b6", "b7", "b8", "b9"];

const makeGame = (overrides: Partial<State> = {}): State => {
  const base = makeState({
    lineupOrder: [LINEUP, []],
    rosterPitchers: [[], ["ace"]],
    ...overrides,
  });
  return { ...base, pitcherGameLog: [[], [createPitcherLogEntry(1, "ace", base)]] };
};

const apply = (state: State, play: Partial<PlayResult>) => {
  const { log, logs } = makeLogs();
  const next = applyPlay(state, makePlay(play), { contact: "hard_grounder", log });
  return { next, logs, pitcher: next.pitcherGameLog[1][0] };
};

const bobble = { kind: "bobble", position: "SS", playerId: "shortstop" } as const;

describe("applyPlay — hits", () => {
  it("moves the runners, scores the run and credits batter and pitcher", () => {
    const state = makeGame({
      baseLayout: [1, 0, 1],
      baseRunnerIds: ["b8", null, "b7"],
      balls: 2,
      strikes: 1,
      pitchKey: 9,
    });
    const { next, logs, pitcher } = apply(state, {
      outcome: "hit",
      hit: Hit.Single,
      moves: [
        { id: "b7", from: 3, to: 4 },
        { id: "b8", from: 1, to: 3 },
        { id: "b1", from: 0, to: 1 },
      ],
      rbi: 1,
      fielded: {
        ...makePlay().fielded!,
        fielder: makeFielder({ position: "RF", playerId: "right" }),
      },
    });
    expect(next).toMatchObject({
      score: [1, 0],
      baseLayout: [1, 0, 1],
      baseRunnerIds: ["b1", null, "b8"],
      batterIndex: [1, 0],
      balls: 0,
      strikes: 0,
      outs: 0,
      pitchKey: 10,
    });
    expect(next.inningRuns[0][0]).toBe(1);
    expect(next.playLog).toHaveLength(1);
    expect(next.playLog[0]).toMatchObject({ playerId: "b1", event: Hit.Single, runs: 1, rbi: 1 });
    expect(next.batterPlateAppearances[0].b1).toBe(1);
    expect(pitcher).toMatchObject({ hitsAllowed: 1, runsAllowed: 1, battersFaced: 1 });
    expect(pitcher.unearnedRuns).toBe(0);
    expect(logs).toContain("One run scores!");
    expect(next.lastBattedBall).toMatchObject({
      pitchKey: 9,
      outcome: "hit",
      fielder: { position: "RF", playerId: "right" },
    });
  });

  it("a misplayed single gives the hit, the error and an unearned run", () => {
    const { next, pitcher } = apply(
      makeGame({ baseLayout: [0, 1, 0], baseRunnerIds: [null, "b8", null] }),
      {
        outcome: "hit",
        hit: Hit.Single,
        moves: [
          { id: "b8", from: 2, to: 4 },
          { id: "b1", from: 0, to: 2 },
        ],
        rbi: 0,
        error: bobble,
        unearnedFrom: [2],
      },
    );
    expect(next.playLog[0]).toMatchObject({ event: Hit.Single, runs: 1, rbi: 0 });
    expect(next.errorLog).toEqual([
      { inning: 1, team: 1, playerId: "shortstop", position: "SS", kind: "bobble" },
    ]);
    expect(pitcher).toMatchObject({ hitsAllowed: 1, runsAllowed: 1, unearnedRuns: 1 });
    // The batter earned first base with a hit, so a run of theirs still counts.
    expect(next.unearnedRunnerIds).toEqual([]);
  });
});

describe("applyPlay — outs", () => {
  it("a run on a ground out drives in the runner without a sacrifice", () => {
    const { next, pitcher } = apply(
      makeGame({ baseLayout: [0, 0, 1], baseRunnerIds: [null, null, "b9"] }),
      {
        moves: [
          { id: "b9", from: 3, to: 4 },
          { id: "b1", from: 0, to: "out" },
        ],
        rbi: 1,
      },
    );
    expect(next).toMatchObject({ outs: 1, score: [1, 0], baseLayout: [0, 0, 0] });
    expect(next.outLog).toEqual([{ team: 0, batterNum: 1, playerId: "b1", rbi: 1 }]);
    expect(pitcher).toMatchObject({ runsAllowed: 1, outsPitched: 1, battersFaced: 1 });
  });

  it("a sacrifice fly is logged as one", () => {
    const { next } = apply(makeGame({ baseLayout: [0, 0, 1], baseRunnerIds: [null, null, "b9"] }), {
      outcome: "fly_out",
      moves: [
        { id: "b9", from: 3, to: 4 },
        { id: "b1", from: 0, to: "out" },
      ],
      rbi: 1,
      isSacFly: true,
    });
    expect(next.outLog[0]).toMatchObject({ isSacFly: true, rbi: 1 });
  });

  it("a double play is two outs and one batter faced", () => {
    const { next, pitcher } = apply(
      makeGame({ baseLayout: [1, 1, 0], baseRunnerIds: ["b9", "b8", null] }),
      {
        outcome: "double_play",
        moves: [
          { id: "b8", from: 2, to: 3 },
          { id: "b9", from: 1, to: "out" },
          { id: "b1", from: 0, to: "out" },
        ],
      },
    );
    expect(next).toMatchObject({
      outs: 2,
      baseLayout: [0, 0, 1],
      baseRunnerIds: [null, null, "b8"],
      batterIndex: [1, 0],
    });
    expect(pitcher).toMatchObject({ outsPitched: 2, battersFaced: 1 });
  });

  it("a double play with one out already ends the half-inning", () => {
    const { next } = apply(
      makeGame({ outs: 1, baseLayout: [1, 0, 0], baseRunnerIds: ["b9", null, null] }),
      {
        outcome: "double_play",
        moves: [
          { id: "b9", from: 1, to: "out" },
          { id: "b1", from: 0, to: "out" },
        ],
      },
    );
    expect(next).toMatchObject({ atBat: 1, outs: 0, baseLayout: [0, 0, 0], batterIndex: [1, 0] });
  });
});

describe("applyPlay — errors and earned runs", () => {
  it("a batter who reaches on an error has an at-bat, no hit, and nobody is out", () => {
    const { next, pitcher, logs } = apply(makeGame(), {
      outcome: "reached_on_error",
      moves: [{ id: "b1", from: 0, to: 1 }],
      error: bobble,
      outsLost: 1,
    });
    expect(next).toMatchObject({
      outs: 0,
      baseLayout: [1, 0, 0],
      baseRunnerIds: ["b1", null, null],
      batterIndex: [1, 0],
      playLog: [],
      missedOuts: 1,
      unearnedRunnerIds: ["b1"],
    });
    expect(next.outLog).toEqual([{ team: 0, batterNum: 1, playerId: "b1", reachedOnError: true }]);
    expect(next.errorLog).toHaveLength(1);
    expect(pitcher).toMatchObject({ hitsAllowed: 0, battersFaced: 1, outsPitched: 0 });
    expect(logs.join(" ")).toMatch(/error on the shortstop/i);
  });

  it("a run by a batter who reached on an error is unearned, even on a home run", () => {
    const { pitcher } = apply(
      makeGame({
        baseLayout: [1, 0, 0],
        baseRunnerIds: ["b9", null, null],
        unearnedRunnerIds: ["b9"],
      }),
      {
        outcome: "home_run",
        hit: Hit.Homerun,
        moves: [
          { id: "b9", from: 1, to: 4 },
          { id: "b1", from: 0, to: 4 },
        ],
        rbi: 2,
        fielded: null,
      },
    );
    expect(pitcher).toMatchObject({ runsAllowed: 2, unearnedRuns: 1 });
  });

  it("nothing is earned once errors have cost the defense a third out", () => {
    const { pitcher } = apply(makeGame({ outs: 2, missedOuts: 1 }), {
      outcome: "home_run",
      hit: Hit.Homerun,
      moves: [{ id: "b1", from: 0, to: 4 }],
      rbi: 1,
      fielded: null,
    });
    expect(pitcher).toMatchObject({ runsAllowed: 1, unearnedRuns: 1 });
  });

  it("a batter who replaces an unearned runner on a force takes over the status", () => {
    const { next } = apply(
      makeGame({
        baseLayout: [1, 0, 0],
        baseRunnerIds: ["b9", null, null],
        unearnedRunnerIds: ["b9"],
      }),
      {
        outcome: "fielders_choice",
        moves: [
          { id: "b9", from: 1, to: "out" },
          { id: "b1", from: 0, to: 1 },
        ],
      },
    );
    expect(next.unearnedRunnerIds).toContain("b1");
  });

  it("a runner who left the bases starts clean the next time up", () => {
    const { next } = apply(
      makeGame({
        baseLayout: [0, 0, 1],
        baseRunnerIds: [null, null, "b9"],
        unearnedRunnerIds: ["b9"],
      }),
      {
        outcome: "hit",
        hit: Hit.Single,
        moves: [
          { id: "b9", from: 3, to: 4 },
          { id: "b1", from: 0, to: 1 },
        ],
      },
    );
    expect(next.unearnedRunnerIds).toEqual([]);
  });

  it("a run on the out that should have ended the inning is unearned", () => {
    const { pitcher } = apply(
      makeGame({
        outs: 1,
        missedOuts: 1,
        baseLayout: [0, 0, 1],
        baseRunnerIds: [null, null, "b9"],
      }),
      {
        moves: [
          { id: "b9", from: 3, to: 4 },
          { id: "b1", from: 0, to: "out" },
        ],
        rbi: 1,
      },
    );
    expect(pitcher).toMatchObject({ runsAllowed: 1, unearnedRuns: 1 });
  });

  it("the defense gets its missed out back when it retires that runner on a double play", () => {
    const state = makeGame({
      missedOuts: 1,
      baseLayout: [1, 0, 0],
      baseRunnerIds: ["b9", null, null],
      unearnedRunnerIds: ["b9"],
      missedOutRunnerIds: ["b9"],
    });
    const { next } = apply(state, {
      outcome: "double_play",
      moves: [
        { id: "b9", from: 1, to: "out" },
        { id: "b1", from: 0, to: "out" },
      ],
    });
    expect(next).toMatchObject({ outs: 2, missedOuts: 0 });
    const { pitcher } = apply(next, {
      outcome: "home_run",
      hit: Hit.Homerun,
      moves: [{ id: "b2", from: 0, to: 4 }],
      fielded: null,
    });
    expect(pitcher).toMatchObject({ runsAllowed: 1, unearnedRuns: 0 });
  });

  it("retiring the runner placed on second in extra innings gives no missed out back", () => {
    const { next } = apply(
      makeGame({
        missedOuts: 1,
        baseLayout: [1, 1, 0],
        baseRunnerIds: ["b8", "b9", null],
        unearnedRunnerIds: ["b9", "b8"],
        missedOutRunnerIds: ["b8"],
      }),
      {
        outcome: "double_play",
        moves: [
          { id: "b9", from: 2, to: "out" },
          { id: "b8", from: 1, to: 2 },
          { id: "b1", from: 0, to: "out" },
        ],
      },
    );
    expect(next).toMatchObject({ missedOuts: 1, missedOutRunnerIds: ["b8"] });
  });

  it("the next half-inning starts clean", () => {
    const { next } = apply(makeGame({ outs: 2, missedOuts: 1, unearnedRunnerIds: ["b9"] }), {});
    expect(next).toMatchObject({ atBat: 1, missedOuts: 0, unearnedRunnerIds: [] });
  });
});
