import { afterEach, describe, expect, it, vi } from "vitest";

import { makeLogs, makeState } from "@test/testHelpers";

import { nextBatter, playerOut } from "./playerOut";

afterEach(() => vi.restoreAllMocks());

describe("playerOut", () => {
  it("one out logs 'One out.' and increments outs", () => {
    const { logs, log } = makeLogs();
    const next = playerOut(makeState({ outs: 0 }), log);
    expect(next.outs).toBe(1);
    expect(logs).toContain("One out.");
  });

  it("two outs logs 'Two outs.' and increments outs", () => {
    const { logs, log } = makeLogs();
    const next = playerOut(makeState({ outs: 1 }), log);
    expect(next.outs).toBe(2);
    expect(logs).toContain("Two outs.");
  });

  it("three outs transitions to next half-inning", () => {
    const { log } = makeLogs();
    const next = playerOut(makeState({ outs: 2, atBat: 0, inning: 1 }), log);
    expect(next.outs).toBe(0);
    expect(next.atBat).toBe(1);
  });

  it("three outs in bottom of 9th with home leading → gameOver", () => {
    const { log } = makeLogs();
    const next = playerOut(makeState({ outs: 2, atBat: 1, inning: 9, score: [1, 2] }), log);
    expect(next.gameOver).toBe(true);
  });

  it("resets strikes and balls when the out completes the plate appearance", () => {
    const { log } = makeLogs();
    const next = playerOut(makeState({ outs: 0, strikes: 2, balls: 3 }), log, true);
    expect(next.strikes).toBe(0);
    expect(next.balls).toBe(0);
  });

  it("preserves the full count when only a runner is retired", () => {
    const { log } = makeLogs();
    const next = playerOut(makeState({ outs: 0, strikes: 2, balls: 3 }), log, false);
    expect(next).toMatchObject({ outs: 1, strikes: 2, balls: 3 });
  });

  it("does NOT rotate batting order when batterCompleted=false (caught stealing)", () => {
    const { log } = makeLogs();
    const next = playerOut(makeState({ batterIndex: [2, 0] }), log, false);
    expect(next.batterIndex[0]).toBe(2);
  });

  it("DOES rotate batting order when batterCompleted=true (strikeout / popup)", () => {
    const { log } = makeLogs();
    const next = playerOut(makeState({ batterIndex: [2, 0] }), log, true);
    expect(next.batterIndex[0]).toBe(3);
  });

  it("does NOT increment outsPitched or battersFaced when batterCompleted=false (caught stealing)", () => {
    const { log } = makeLogs();
    const pitcherEntry = {
      teamIdx: 1 as 0 | 1,
      pitcherId: "p1",
      inningEntered: 1,
      halfEntered: 0 as 0 | 1,
      scoreOnEntry: [0, 0] as [number, number],
      outsPitched: 5,
      battersFaced: 7,
      pitchesThrown: 0,
      hitsAllowed: 2,
      walksAllowed: 1,
      strikeoutsRecorded: 2,
      runsAllowed: 0,
      homersAllowed: 0,
    };
    // atBat=0 → away batting → home pitching (teamIdx=1)
    const next = playerOut(
      makeState({ atBat: 0, pitcherGameLog: [[], [pitcherEntry]] }),
      log,
      false,
    );
    expect(next.pitcherGameLog![1][0].outsPitched).toBe(5); // unchanged — runner out, not batter out
    expect(next.pitcherGameLog![1][0].battersFaced).toBe(7); // unchanged
  });

  it("DOES increment outsPitched and battersFaced when batterCompleted=true (strikeout)", () => {
    const { log } = makeLogs();
    const pitcherEntry = {
      teamIdx: 1 as 0 | 1,
      pitcherId: "p1",
      inningEntered: 1,
      halfEntered: 0 as 0 | 1,
      scoreOnEntry: [0, 0] as [number, number],
      outsPitched: 5,
      battersFaced: 7,
      pitchesThrown: 0,
      hitsAllowed: 2,
      walksAllowed: 1,
      strikeoutsRecorded: 2,
      runsAllowed: 0,
      homersAllowed: 0,
    };
    const next = playerOut(
      makeState({ atBat: 0, pitcherGameLog: [[], [pitcherEntry]] }),
      log,
      true,
    );
    expect(next.pitcherGameLog![1][0].outsPitched).toBe(6); // incremented — batter's PA is done
    expect(next.pitcherGameLog![1][0].battersFaced).toBe(8); // incremented
  });

  it("batting order does NOT reset between half-innings", () => {
    const { log } = makeLogs();
    const next = playerOut(
      makeState({ outs: 2, atBat: 0, inning: 1, batterIndex: [5, 0] }),
      log,
      true,
    );
    expect(next.atBat).toBe(1);
    expect(next.batterIndex[0]).toBe(6);
    expect(next.batterIndex[1]).toBe(0);
  });
});

describe("nextBatter", () => {
  it("advances batterIndex for the team currently at bat (team 0)", () => {
    const next = nextBatter(makeState({ atBat: 0, batterIndex: [3, 5] }));
    expect(next.batterIndex[0]).toBe(4);
    expect(next.batterIndex[1]).toBe(5);
  });

  it("advances batterIndex for the team currently at bat (team 1)", () => {
    const next = nextBatter(makeState({ atBat: 1, batterIndex: [3, 5] }));
    expect(next.batterIndex[0]).toBe(3);
    expect(next.batterIndex[1]).toBe(6);
  });

  it("wraps from position 8 back to 0 (end of lineup)", () => {
    const next = nextBatter(makeState({ atBat: 0, batterIndex: [8, 0] }));
    expect(next.batterIndex[0]).toBe(0);
  });
});
