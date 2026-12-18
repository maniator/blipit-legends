import type { State } from "@feat/gameplay/context/gameStateTypes";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import type { SimulationOutcome } from "@feat/gameplay/context/simulationEvents";
import { getRngState, reinitSeed } from "@shared/utils/rng";
import { describe, expect, it } from "vitest";

import {
  broadcastPlayDuration,
  createBroadcastSnapshot,
  deriveBroadcastPlay,
  sampleBroadcastIdle,
  sampleBroadcastPlay,
} from "./index";

const game: State = {
  ...createFreshGameState(["away", "home"]),
  gameInstanceId: "broadcast-test",
};
const state = (overrides: Partial<State> = {}): State => ({ ...game, ...overrides });
const snapshot = (overrides: Partial<State> = {}) => createBroadcastSnapshot(state(overrides));
function eventSnapshot(before: State, after: State, outcome: SimulationOutcome, sequence = 1) {
  return createBroadcastSnapshot(after, [], { before, after, outcome, sequence });
}

describe("read-only broadcast model", () => {
  it("builds both pitching and batting roles with stable identities without consuming gameplay RNG", () => {
    reinitSeed("broadcast");
    const before = getRngState();
    const a = snapshot();
    expect(a.players.filter((p) => p.role === "pitcher")).toHaveLength(1);
    expect(a.players.filter((p) => p.role === "fielder")).toHaveLength(7);
    expect(a.players.filter((p) => p.role === "catcher")).toHaveLength(1);
    expect(a.players.filter((p) => p.role === "batter")).toHaveLength(1);
    expect(snapshot().players).toEqual(a.players);
    expect(getRngState()).toEqual(before);
  });

  it("only animates a new source event, never a restored or repeated one", () => {
    const a = snapshot();
    const b = eventSnapshot(state(), state({ pitchKey: 1, balls: 1 }), {
      kind: "ball",
      pitchType: "fastball",
      swung: false,
    });
    expect(deriveBroadcastPlay(null, a)).toBeNull();
    expect(deriveBroadcastPlay(a, a)).toBeNull();
    expect(deriveBroadcastPlay(a, snapshot({ pitchKey: 1, balls: 1 }))).toBeNull();
    expect(deriveBroadcastPlay(b, b)).toBeNull();
    expect(deriveBroadcastPlay(b, a)).toBeNull();
    expect(deriveBroadcastPlay(a, { ...b, gameId: "other-game" })).toBeNull();
    expect(deriveBroadcastPlay(a, { ...b, pitchKey: 2 })).toBeNull();
    const play = deriveBroadcastPlay(a, b)!;
    expect(play.kind).toBe("ball");
    expect(play.pitchType).toBe("fastball");
    expect(sampleBroadcastPlay(play, 1)).toEqual(sampleBroadcastIdle(b));
  });

  it("uses the typed event's actual pre-state after batched manager substitutions", () => {
    const prior = state({ rosterPitchers: [[], ["starter", "reliever"]] });
    const before = { ...prior, activePitcherIdx: [0, 1] as [number, number] };
    const after = { ...before, pitchKey: 1 };
    const current = eventSnapshot(
      before,
      after,
      { kind: "called-strike", pitchType: "slider", swung: false },
      3,
    );
    const play = deriveBroadcastPlay(createBroadcastSnapshot(prior), current)!;
    expect(play.before.players.find((p) => p.role === "pitcher")?.id).toBe("reliever");
  });

  it.each<SimulationOutcome>([
    { kind: "called-strike", pitchType: "slider", swung: false },
    { kind: "swinging-strike", pitchType: "changeup", swung: true },
    { kind: "strikeout", pitchType: "fastball", swung: false },
    { kind: "foul", pitchType: "curveball", swung: true },
    { kind: "groundout", contact: "ground", forceBase: 1 },
    { kind: "double-play", contact: "ground", forceBase: 2 },
    { kind: "fielder-choice", contact: "ground", forceBase: 2 },
    { kind: "flyout", contact: "pop" },
    { kind: "flyout", contact: "deep" },
    { kind: "groundout", contact: "ground", sacrificeBunt: true },
    { kind: "steal", targetBase: 2 },
    { kind: "caught-stealing", targetBase: 3 },
    { kind: "shift", shifted: true },
    {
      kind: "substitution",
      team: 0,
      substitution: "batter",
      playerInId: "new",
      playerOutId: "old",
    },
  ])("maps typed outcome $kind directly", (outcome) => {
    const play = deriveBroadcastPlay(
      snapshot(),
      eventSnapshot(state(), state({ pitchKey: 1 }), outcome),
    )!;
    expect(play.kind).toBe(outcome.kind);
    for (const progress of [0.2, 0.45, 0.7, 0.95, 1]) {
      expect(sampleBroadcastPlay(play, progress).ball.every(Number.isFinite)).toBe(true);
    }
  });

  it.each([
    ["single", [1, 0, 0]],
    ["double", [0, 1, 0]],
    ["triple", [0, 0, 1]],
    ["home-run", [0, 0, 0]],
  ] as const)("honors typed hit %s and settles on authoritative occupancy", (kind, baseLayout) => {
    const before = snapshot();
    const id = before.players.find((p) => p.role === "batter")!.id;
    const after = eventSnapshot(
      state(),
      state({
        pitchKey: 1,
        batterIndex: [1, 0],
        baseLayout: [...baseLayout],
        baseRunnerIds: [
          baseLayout[0] ? id : null,
          baseLayout[1] ? id : null,
          baseLayout[2] ? id : null,
        ],
        score: [kind === "home-run" ? 1 : 0, 0],
      }),
      { kind, contact: "fly" },
    );
    const play = deriveBroadcastPlay(before, after)!;
    expect(play.kind).toBe(kind);
    for (const progress of [0, 0.2, 0.45, 0.7, 0.95, 1]) {
      const frame = sampleBroadcastPlay(play, progress);
      expect(frame.ball.every(Number.isFinite)).toBe(true);
      expect(frame.players.every((p) => p.position.every(Number.isFinite))).toBe(true);
      expect(frame).toEqual(sampleBroadcastPlay(play, progress));
    }
    expect(sampleBroadcastPlay(play, 1)).toEqual(sampleBroadcastIdle(after));
  });

  it("shortens or skips presentation at fast autoplay speeds", () => {
    expect(broadcastPlayDuration(0)).toBe(0);
    expect(broadcastPlayDuration(150)).toBe(0);
    expect(broadcastPlayDuration(700)).toBeLessThan(broadcastPlayDuration(1200));
    expect(broadcastPlayDuration(4500)).toBe(4200);
    expect(broadcastPlayDuration(Infinity)).toBe(0);
  });

  it("represents ball four even when simulation pitchKey increments twice", () => {
    const before = state({ balls: 3, pitchKey: 5 });
    const after = state({ pitchKey: 7, batterIndex: [1, 0], baseLayout: [1, 0, 0] });
    const play = deriveBroadcastPlay(
      createBroadcastSnapshot(before),
      eventSnapshot(before, after, { kind: "walk", pitchType: "slider", intentional: false }),
    )!;
    expect(play.kind).toBe("walk");
    expect(play.pitchType).toBe("slider");
  });

  it("renders an inning-ending strikeout with the original pitcher and batter, then settles teams", () => {
    const before = state({ outs: 2, strikes: 2 });
    const after = eventSnapshot(before, state({ pitchKey: 1, atBat: 1 }), {
      kind: "strikeout",
      swung: true,
      pitchType: "fastball",
    });
    const play = deriveBroadcastPlay(createBroadcastSnapshot(before), after)!;
    expect(play.halfChanged).toBe(true);
    expect(sampleBroadcastPlay(play, 0.2).players.find((p) => p.role === "batter")?.team).toBe(0);
    expect(sampleBroadcastPlay(play, 1).players.find((p) => p.role === "batter")?.team).toBe(1);
  });

  it("reads stable player identity, assigned defensive positions, and modern runner IDs", () => {
    const before = snapshot({
      lineupOrder: [
        ["custom", "next"],
        ["homeC", "home1", "home2", "home3", "homeSS", "homeLF", "homeCF", "homeRF", "homeDH"],
      ],
      lineupPositions: [[], ["C", "1B", "2B", "3B", "SS", "LF", "CF", "RF", "DH"]],
      playerOverrides: [
        { custom: { nickname: "Avery", handedness: "L" }, next: { nickname: "Fin" } },
        { homeSS: { nickname: "Niko", position: "RF" } },
      ],
      handednessByTeam: [{ custom: "L" }, {}],
      rosterPitchers: [[], ["starter", "relief"]],
      activePitcherIdx: [0, 1],
    });
    expect(before.players.find((p) => p.role === "batter")).toMatchObject({
      id: "custom",
      name: "Avery",
      handedness: "L",
    });
    expect(before.players.find((p) => p.id === "homeSS")).toMatchObject({
      name: "Niko",
      slot: "SS",
    });
    expect(before.players.find((p) => p.role === "pitcher")?.id).toBe("relief");
    expect(before.players.some((p) => p.id === "homeDH")).toBe(false);
    const next = snapshot({
      baseLayout: [1, 0, 0],
      baseRunnerIds: ["custom", null, null],
      lineupOrder: [["custom", "next"], []],
      batterIndex: [1, 0],
      playerOverrides: [{ custom: { nickname: "Avery", handedness: "L" } }, {}],
    });
    expect(next.players.find((p) => p.role === "runner")).toMatchObject({
      id: "custom",
      name: "Avery",
      number: before.players.find((p) => p.id === "custom")?.number,
      color: before.players.find((p) => p.id === "custom")?.color,
    });
  });

  it.each(["steal", "caught-stealing"] as const)(
    "orders runner and throw according to %s",
    (kind) => {
      const runner = "away_b3";
      const before = state({ baseLayout: [1, 0, 0], baseRunnerIds: [runner, null, null] });
      const success = kind === "steal";
      const after = eventSnapshot(
        before,
        {
          ...before,
          pitchKey: 1,
          baseLayout: success ? [0, 1, 0] : [0, 0, 0],
          baseRunnerIds: success ? [null, runner, null] : [null, null, null],
        },
        { kind, targetBase: 2 },
      );
      const play = deriveBroadcastPlay(createBroadcastSnapshot(before), after)!;
      const frame = sampleBroadcastPlay(play, 0.82);
      const player = frame.players.find((p) => p.id === runner)!;
      expect(play.stealBase).toBe(2);
      expect(frame.ball[2]).toBeGreaterThan(20);
      if (success) expect(Math.abs(player.position[0])).toBeLessThan(0.1);
      // First base is to the catcher's right (-X) in Three's right-handed world.
      else expect(player.position[0]).toBeLessThan(-1);
    },
  );
});
