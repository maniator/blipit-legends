import type { GameAction, State } from "@feat/gameplay/context/index";
import { getRngState, reinitSeed } from "@shared/utils/rng";
import { generateRoster } from "@shared/utils/roster";
import { describe, expect, it } from "vitest";

import { makeLogs, makeReducer, makeState } from "@test/testHelpers";

import type { ChallengeDecision } from "./decisionTypes";
import { nextHalfInning } from "./gameOver";
import { backfillRestoredState } from "./initialState";
import { resolvePitch } from "./pitchResolutionPipeline";
import type { ChallengeRules } from "./umpireChallenge";
import { resolveCalledPitch } from "./umpireChallenge";

type Answer = (decision: ChallengeDecision) => boolean;

interface PlayOptions {
  challenges?: ChallengeRules;
  answer?: Answer;
  start?: Partial<State>;
  maxInning?: number;
}

const away = generateRoster("New York Mets");
const home = generateRoster("New York Yankees");

const startingState = (overrides: Partial<State> = {}): State =>
  makeState({
    teams: ["New York Mets", "New York Yankees"],
    lineupOrder: [away.batters.map((b) => b.id), home.batters.map((b) => b.id)],
    rosterPitchers: [[away.pitcher.id], [home.pitcher.id]],
    ...overrides,
  });

/** Plays a game through the real pitch pipeline and reducer. */
const play = (
  seed: string,
  { challenges, answer = () => false, start, maxInning = 30 }: PlayOptions = {},
) => {
  reinitSeed(seed);
  const { reducer, logs } = makeReducer();
  const decisions: ChallengeDecision[] = [];
  let state = startingState(start);
  const dispatch = (action: GameAction) => {
    state = reducer(state, action);
  };
  for (let i = 0; i < 3000 && !state.gameOver && state.inning <= maxInning; i++) {
    if (state.pendingDecision?.kind === "challenge") {
      decisions.push(state.pendingDecision);
      dispatch({ type: answer(state.pendingDecision) ? "challenge_call" : "skip_decision" });
      continue;
    }
    resolvePitch({
      currentState: state,
      effectiveStrategy: "balanced",
      onePitchMod: null,
      challenges,
      dispatch,
    });
  }
  return { state, logs, decisions, rng: getRngState() };
};

const seeds = Array.from({ length: 40 }, (_, i) => `ump${i}`);

const heldCall = (overrides: Partial<ChallengeDecision> = {}): ChallengeDecision => ({
  kind: "challenge",
  call: "strike",
  callNumber: 3,
  look: "close",
  missed: true,
  teamIdx: 0,
  challengesLeft: 2,
  ...overrides,
});

describe("umpire challenges — the game underneath", () => {
  it("plays out exactly the same when every held call is accepted", () => {
    for (const seed of seeds.slice(0, 12)) {
      const off = play(seed, { maxInning: 9 });
      // The other team starts with no challenges, so nothing at all is overturned.
      const on = play(seed, {
        maxInning: 9,
        challenges: { humanTeam: 0 },
        start: { challengesRemaining: [2, 0] },
      });
      expect(on.decisions.length).toBeGreaterThan(0);
      expect(on.rng).toEqual(off.rng);
      const { decisionLog: _a, challengesRemaining: _c, ...onGame } = on.state;
      const {
        decisionLog: _d,
        umpireMissRate: _e,
        challengesRemaining: _f,
        ...offGame
      } = off.state;
      expect(onGame).toEqual(offGame);
    }
  });

  it("gives the same game for the same seed and the same answers", () => {
    const options = { challenges: { humanTeam: 1 as const }, answer: () => true };
    expect(play("repeat", options)).toEqual(play("repeat", options));
  });

  it("overturns nothing with a perfect umpire and more with a poor one", () => {
    const overturned = (umpireMissRate: number) =>
      seeds
        .flatMap(
          (s) => play(s, { challenges: { humanTeam: null }, start: { umpireMissRate } }).logs,
        )
        .filter((line) => line.startsWith("Call overturned")).length;
    expect(overturned(0)).toBe(0);
    expect(overturned(90)).toBeGreaterThan(overturned(30));
  });

  it("makes calls that look wrong a better bet than close ones, and neither certain", () => {
    const decisions = Array.from({ length: 150 }, (_, i) =>
      play(`look${i}`, { challenges: { humanTeam: 0 } }),
    ).flatMap((g) => g.decisions);
    const missedShare = (look: string) => {
      const some = decisions.filter((d) => d.look === look);
      return some.filter((d) => d.missed).length / some.length;
    };
    expect(missedShare("wrong")).toBeGreaterThan(missedShare("close") + 0.2);
    expect(missedShare("wrong")).toBeLessThan(1);
    expect(missedShare("close")).toBeGreaterThan(0.1);
  });

  it("only ever holds calls that go against the manager's team", () => {
    const { decisions } = play("against", { challenges: { humanTeam: 1 } });
    expect(decisions.length).toBeGreaterThan(0);
    expect(decisions.every((d) => d.teamIdx === 1)).toBe(true);
  });

  it("never asks a team with no challenges left", () => {
    const { decisions } = play("none-left", {
      challenges: { humanTeam: 0 },
      start: { challengesRemaining: [0, 0] },
      maxInning: 9,
    });
    expect(decisions).toEqual([]);
  });

  it("applies the call straight away when challenges are off", () => {
    const { log } = makeLogs();
    const next = resolveCalledPitch(startingState(), log, { call: "strike", callRoll: 1 });
    expect(next.strikes).toBe(1);
  });
});

describe("umpire challenges — settling a held call", () => {
  const settle = (state: State, type: string, payload?: unknown) => {
    const { reducer, logs } = makeReducer();
    return { next: reducer(state, { type, payload }), logs };
  };

  it("turns a missed strike three into a ball and keeps the challenge", () => {
    const state = startingState({ strikes: 2, balls: 1, pendingDecision: heldCall() });
    const { next, logs } = settle(state, "challenge_call");
    expect(next).toMatchObject({ strikes: 2, balls: 2, outs: 0, pendingDecision: null });
    expect(next.challengesRemaining).toEqual([2, 2]);
    expect(next.strikeoutLog).toEqual([]);
    expect(next.pitcherPitchCount).toEqual([0, 1]);
    expect(logs).toContain("Call overturned! It was a ball.");
  });

  it("turns a missed ball four into strike three", () => {
    const pendingDecision = heldCall({ call: "ball", teamIdx: 1 });
    const state = startingState({ strikes: 2, balls: 3, pendingDecision });
    const { next } = settle(state, "challenge_call");
    expect(next).toMatchObject({ strikes: 0, balls: 0, outs: 1, baseLayout: [0, 0, 0] });
    expect(next.strikeoutLog).toHaveLength(1);
    expect(next.playLog).toEqual([]);
  });

  it("costs a challenge when the call was right", () => {
    const state = startingState({ strikes: 2, pendingDecision: heldCall({ missed: false }) });
    const { next, logs } = settle(state, "challenge_call");
    expect(next.outs).toBe(1);
    expect(next.challengesRemaining).toEqual([1, 2]);
    expect(logs).toContain("The call stands. 1 left.");
  });

  it("applies the call as made when the manager accepts it", () => {
    const state = startingState({ strikes: 1, pendingDecision: heldCall() });
    const { next } = settle(state, "skip_decision");
    expect(next).toMatchObject({ strikes: 2, balls: 0, pendingDecision: null });
    expect(next.challengesRemaining).toEqual([2, 2]);
  });

  it("ends the game when an overturned strike walks in the winning run", () => {
    const state = startingState({
      inning: 9,
      atBat: 1,
      balls: 3,
      strikes: 2,
      baseLayout: [1, 1, 1],
      pendingDecision: heldCall({ teamIdx: 1 }),
    });
    const { next } = settle(state, "challenge_call");
    expect(next.score).toEqual([0, 1]);
    expect(next.gameOver).toBe(true);
  });

  it("ignores a late challenge once the call has been settled", () => {
    const state = startingState({ strikes: 1 });
    expect(settle(state, "challenge_call").next).toBe(state);
  });

  it("settles the call before its batter or pitcher is replaced", () => {
    const pendingDecision = heldCall({ call: "ball", teamIdx: 1 });
    const state = startingState({
      pendingDecision,
      rosterPitchers: [[away.pitcher.id], [home.pitcher.id, "reliever"]],
    });
    const { next } = settle(state, "make_substitution", {
      teamIdx: 1,
      kind: "pitcher",
      pitcherIdx: 1,
    });
    expect(next).toMatchObject({ balls: 1, pendingDecision: null, activePitcherIdx: [0, 1] });
    expect(next.pitcherPitchCount).toEqual([0, 0]);
  });

  it("keeps the call waiting when somebody else is replaced", () => {
    const pendingDecision = heldCall();
    const state = startingState({ pendingDecision, rosterBench: [["bench"], []] });
    const { next } = settle(state, "make_substitution", {
      teamIdx: 0,
      kind: "batter",
      lineupIdx: 5,
      benchPlayerId: "bench",
    });
    expect(next.pendingDecision).toEqual(pendingDecision);
    expect(next.lineupOrder[0][5]).toBe("bench");
  });
});

describe("umpire challenges — extra innings and old saves", () => {
  it("gives a team with none left one challenge per extra inning, without adding up", () => {
    const { log } = makeLogs();
    const ninth = startingState({ inning: 9, atBat: 1, challengesRemaining: [0, 2] });
    const tenth = nextHalfInning(ninth, log);
    expect(tenth.challengesRemaining).toEqual([1, 2]);
    const bottom = nextHalfInning({ ...tenth, challengesRemaining: [0, 2] }, log);
    expect(bottom.challengesRemaining).toEqual([0, 2]);
    expect(nextHalfInning(tenth, log).challengesRemaining).toEqual([1, 2]);
  });

  it("gives a save from before challenges two for each team", () => {
    const { challengesRemaining: _, ...oldSave } = startingState();
    expect(backfillRestoredState(oldSave as State).challengesRemaining).toEqual([2, 2]);
  });
});
