import type { GameAction, ResolvedPlayerMods, State } from "@feat/gameplay/context/index";
import { backfillRestoredState, createFreshGameState } from "@feat/gameplay/context/initialState";
import { resolvePitch } from "@feat/gameplay/context/pitchResolutionPipeline";
import { ZERO_MODS } from "@feat/gameplay/context/resolvePlayerMods";
import { getRngState, peekSeed, reinitSeed, restoreRng, restoreSeed } from "@shared/utils/rng";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeReducer, makeState, mockRandom } from "@test/testHelpers";

import * as recording from "./recordPitch";
import { describePitch } from "./recordPitch";

const last = (state: State) => state.atBatPitches?.at(-1);
const act = (state: State, type: string, payload?: unknown): State =>
  makeReducer().reducer(state, { type, payload });

/** Plays `pitches` more pitches the way the app does. */
const playOn = (start: State, pitches: number): { state: State; seen: State[]; logs: string[] } => {
  const { reducer, logs } = makeReducer();
  let state = start;
  const seen: State[] = [];
  const dispatch = (action: GameAction) => {
    state = reducer(state, action);
    seen.push(state);
  };
  for (let i = 0; i < pitches && !state.gameOver; i++)
    resolvePitch({
      currentState: state,
      effectiveStrategy: "balanced",
      onePitchMod: null,
      dispatch,
    });
  return { state, seen, logs };
};

beforeEach(() => {
  reinitSeed("pitch");
});
afterEach(() => {
  vi.restoreAllMocks();
});

describe("recordPitch", () => {
  it.each([
    ["strike", { swung: true, pitchType: "slider" }, "swinging_strike", "slider"],
    ["strike", { swung: false, pitchType: "slider" }, "called_strike", "slider"],
    ["strike", undefined, "called_strike", null],
    ["foul", { pitchType: "changeup" }, "foul", "changeup"],
    ["hit", { battedBallType: "line_drive", pitchType: "fastball" }, "in_play", "fastball"],
    ["bunt_attempt", {}, "in_play", null],
    ["intentional_walk", undefined, "intentional_walk", null],
  ])("records %s %o as %s", (type, payload, outcome, pitchType) => {
    const before = makeState({ balls: 1, strikes: 1, pitchKey: 9, baseLayout: [1, 0, 0] });
    expect(last(act(before, type, payload))).toMatchObject({
      outcome,
      pitchType,
      bunt: type === "bunt_attempt",
      balls: 1,
      strikes: 1,
      pitchKey: 9,
    });
  });

  it.each([
    ["ball", { balls: 1, strikes: 1 }, 0.999],
    ["called_strike", { balls: 1, strikes: 1 }, 0],
    ["ball", { balls: 3, strikes: 2 }, 0.999],
    ["called_strike", { balls: 3, strikes: 2 }, 0],
    ["called_strike", { balls: 0, strikes: 2, outs: 2 }, 0],
    ["ball", { balls: 3, strikes: 0, inning: 9, atBat: 1, baseLayout: [1, 1, 1] }, 0.999],
  ])("tells a taken %s from the count %o", (outcome, situation, roll) => {
    mockRandom(roll);
    const after = act(makeState(situation as Partial<State>), "wait", { pitchType: "fastball" });
    const pitch = last(after)!;
    expect(pitch.outcome).toBe(outcome);
    const farthest = Math.max(Math.abs(pitch.location.x), Math.abs(pitch.location.y));
    expect(farthest <= 1).toBe(outcome === "called_strike");
  });

  it("names the batter and pitcher of the pitch, not the next ones", () => {
    const before = makeState({
      strikes: 2,
      outs: 2,
      lineupOrder: [["a1", "a2"], ["h1"]],
      rosterPitchers: [["ap"], ["hp"]],
      handednessByTeam: [
        { a1: "S", ap: "R" },
        { h1: "R", hp: "L" },
      ],
    });
    const after = act(before, "strike", { swung: true });
    expect(after.atBat).toBe(1);
    expect(last(after)).toMatchObject({
      batterId: "a1",
      pitcherId: "hp",
      batterSide: "R",
      pitcherHand: "L",
    });
  });

  it("collects one at-bat, keeps it once finished, and starts over with the next", () => {
    let state = makeState();
    state = act(state, "strike", { swung: true });
    state = act(state, "foul", {});
    state = act(state, "foul", {});
    state = act(state, "strike", { swung: true });
    expect(state.strikes).toBe(0);
    expect(state.atBatPitches?.map((p) => p.strikes)).toEqual([0, 1, 2, 2]);
    state = act(state, "foul", {});
    expect(state.atBatPitches).toHaveLength(1);
  });

  it("leaves the list alone for steals and decisions", () => {
    mockRandom(0);
    const thrown = act(makeState({ baseLayout: [1, 0, 0] }), "foul", {});
    const stolen = act(thrown, "steal_attempt", { successPct: 100, base: 0 });
    expect(stolen.pitchKey).toBe(thrown.pitchKey + 1);
    expect(stolen.atBatPitches).toBe(thrown.atBatPitches);
    expect(act(thrown, "skip_decision").atBatPitches).toBe(thrown.atBatPitches);
  });

  it("is empty in a new game", () => {
    expect(createFreshGameState(["A", "B"]).atBatPitches).toEqual([]);
    expect(act(act(makeState(), "foul", {}), "reset").atBatPitches).toEqual([]);
  });

  it("gives the same record when the same pitch is applied twice", () => {
    const before = Object.freeze(
      makeState({ strikes: 1, atBatPitches: Object.freeze([]) as never }),
    );
    const position = getRngState()!;
    const once = act(before, "wait", { pitchType: "curveball" });
    restoreRng(position);
    expect(act(before, "wait", { pitchType: "curveball" })).toEqual(once);
  });

  it("does not depend on the game's random position", () => {
    // React may run the reducer twice for one action, by which time the game has drawn more.
    const before = makeState({ strikes: 1 });
    const once = act(before, "hit", { battedBallType: "line_drive", pitchType: "fastball" });
    const twice = act(before, "hit", { battedBallType: "line_drive", pitchType: "fastball" });
    expect(twice.atBatPitches).toEqual(once.atBatPitches);
  });

  it("tells a handler the same location beforehand that it stores afterwards", () => {
    const before = makeState({ balls: 2 });
    const action = { type: "hit", payload: { battedBallType: "pop_up", pitchType: "slider" } };
    const foretold = describePitch(before, action, "in_play");
    expect(last(act(before, action.type, action.payload))).toEqual(foretold);
  });

  it("keeps one list when a pinch hitter comes in mid-count, naming each batter", () => {
    let state = makeState({
      lineupOrder: [["a1"], ["h1"]],
      rosterBench: [["b1"], []],
      handednessByTeam: [{ a1: "R", b1: "L" }, {}],
    });
    state = act(state, "foul", {});
    state = act(state, "make_substitution", {
      teamIdx: 0,
      kind: "batter",
      lineupIdx: 0,
      benchPlayerId: "b1",
    });
    state = act(state, "foul", {});
    expect(state.atBatPitches?.map((p) => [p.batterId, p.batterSide, p.strikes])).toEqual([
      ["a1", "R", 0],
      ["b1", "L", 1],
    ]);
  });

  it("uses the pitching team's control and tiredness", () => {
    const spread = (pitcher: Partial<ResolvedPlayerMods>, pitches: number, team: 0 | 1 = 1) => {
      const mods = { ...ZERO_MODS, ...pitcher };
      const xs = Array.from({ length: 1500 }, (_, pitchKey) => {
        const before = makeState({
          pitchKey,
          rosterPitchers: [["ap"], ["hp"]],
          resolvedMods: team === 1 ? [{}, { hp: mods }] : [{ ap: mods }, {}],
          pitcherPitchCount: team === 1 ? [0, pitches] : [pitches, 0],
        });
        return Math.abs(describePitch(before, { type: "wait" }, "ball").location.x);
      });
      return xs.reduce((sum, x) => sum + x, 0) / xs.length;
    };
    const fresh = spread({}, 0);
    expect(spread({ controlMod: -20 }, 0)).toBeGreaterThan(fresh);
    expect(spread({ controlMod: 20 }, 0)).toBeLessThan(fresh);
    expect(spread({}, 200)).toBeGreaterThan(fresh);
    expect(spread({ controlMod: -20 }, 200, 0)).toBe(fresh);
  });

  it("works without a seed and does not start one", async () => {
    vi.resetModules();
    const rng = await import("@shared/utils/rng");
    const { recordPitch } = await import("./recordPitch");
    const state = makeState();
    expect(recordPitch(state, { type: "foul" }, state).atBatPitches).toHaveLength(1);
    expect(rng.peekSeed()).toBeNull();
    expect(rng.getRngState()).toBeNull();
  });
});

describe("pitch locations over whole games", () => {
  const RECORDED_GAMES = 5;
  const NO_LIMIT = 3000;

  it("agrees with every call, and never holds more than one at-bat", () => {
    for (let game = 0; game < RECORDED_GAMES; game++) {
      reinitSeed(`game${game}`);
      const { state, seen } = playOn(makeState(), NO_LIMIT);
      expect(state.gameOver).toBe(true);
      for (const { atBatPitches = [] } of seen) {
        const [first] = atBatPitches;
        expect([first.balls, first.strikes]).toEqual([0, 0]);
        expect(new Set(atBatPitches.map((p) => p.batterId)).size).toBe(1);
        const { outcome, location, pitchType } = atBatPitches.at(-1)!;
        const farthest = Math.max(Math.abs(location.x), Math.abs(location.y));
        expect(pitchType).not.toBeNull();
        if (outcome === "called_strike") expect(farthest).toBeLessThanOrEqual(1);
        if (outcome === "ball") expect(farthest).toBeGreaterThan(1);
      }
    }
  });

  it("changes nothing else in the game", () => {
    const play = (seed: string) => {
      reinitSeed(seed);
      const { state, logs } = playOn(makeState({ gameInstanceId: "game_1" }), NO_LIMIT);
      const { atBatPitches, ...game } = state;
      return { atBatPitches, everythingElse: { game, logs, random: getRngState() } };
    };
    const seeds = Array.from({ length: 25 }, (_, i) => `unchanged${i}`);
    const recorded = seeds.map(play);
    const record = vi.spyOn(recording, "recordPitch").mockImplementation((_b, _a, after) => after);
    const plain = seeds.map(play);
    expect(record).toHaveBeenCalled();
    expect(plain.every((game) => game.atBatPitches === undefined)).toBe(true);
    expect(recorded.every((game) => game.atBatPitches?.length)).toBe(true);
    expect(recorded.map((g) => g.everythingElse)).toEqual(plain.map((g) => g.everythingElse));
  });

  it("announces and resolves a hit the same with or without its pitch type", () => {
    const hit = (payload: object) => {
      reinitSeed("hit");
      const { reducer, logs } = makeReducer();
      const { atBatPitches: _, ...game } = reducer(makeState(), { type: "hit", payload });
      return { game, logs, random: getRngState() };
    };
    const payload = { battedBallType: "line_drive", strategy: "balanced" };
    expect(hit({ ...payload, pitchType: "slider" })).toEqual(hit(payload));
  });

  it("resumes a save mid at-bat to the same pitches and the same game", () => {
    const start = makeState({ gameInstanceId: "game_1" });
    const middle = playOn(start, 101).seen.find((s, i) => i > 60 && s.balls + s.strikes > 1)!;
    // Replay to that exact pitch so the saved random position matches it.
    reinitSeed("pitch");
    const { reducer } = makeReducer();
    let state = start;
    while (state.pitchKey !== middle.pitchKey)
      resolvePitch({
        currentState: state,
        effectiveStrategy: "balanced",
        onePitchMod: null,
        dispatch: (action) => (state = reducer(state, action)),
      });
    expect(state).toEqual(middle);
    const saved = JSON.stringify({
      state,
      rngState: getRngState(),
      seed: peekSeed()!.toString(36),
    });
    const uninterrupted = playOn(state, NO_LIMIT);

    const resume = (raw: { state: State; rngState: number; seed: string }) => {
      reinitSeed("other");
      restoreSeed(raw.seed);
      restoreRng(raw.rngState);
      return playOn(backfillRestoredState(raw.state), NO_LIMIT);
    };
    const resumed = resume(JSON.parse(saved));
    const pitches = ({ seen }: { seen: State[] }) => seen.map((s) => s.atBatPitches);
    expect(pitches(resumed)).toEqual(pitches(uninterrupted));
    expect(resumed.state.score).toEqual(uninterrupted.state.score);

    // A save written before locations existed plays out exactly the same.
    const old = JSON.parse(saved);
    delete old.state.atBatPitches;
    const fromOldSave = resume(old);
    expect(fromOldSave.seen[0].atBatPitches).toHaveLength(1);
    expect(fromOldSave.state).toEqual(resumed.state);
  });
});
