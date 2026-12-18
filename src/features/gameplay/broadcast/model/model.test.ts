import type { State } from "@feat/gameplay/context/gameStateTypes";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import { Hit } from "@shared/constants/hitTypes";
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
const snapshot = (state: Partial<State> = {}, log: string[] = []) =>
  createBroadcastSnapshot({ ...game, ...state, log });

describe("read-only broadcast model", () => {
  it("builds both pitching and batting roles with stable identities without consuming gameplay RNG", () => {
    reinitSeed("broadcast");
    const before = getRngState();
    const a = snapshot();
    expect(a.players.filter((player) => player.role === "pitcher")).toHaveLength(1);
    expect(a.players.filter((player) => player.role === "fielder")).toHaveLength(7);
    expect(a.players.filter((player) => player.role === "catcher")).toHaveLength(1);
    expect(a.players.filter((player) => player.role === "batter")).toHaveLength(1);
    expect(snapshot().players).toEqual(a.players);
    expect(getRngState()).toEqual(before);
  });

  it("only animates new, adjacent events, not restored or batched state", () => {
    const a = snapshot();
    const b = snapshot({ pitchKey: 1, balls: 1 }, ["Fastball — ball 1."]);
    const c = snapshot({ pitchKey: 2, balls: 2 }, ["Fastball — ball 2.", "Fastball — ball 1."]);
    expect(deriveBroadcastPlay(null, a)).toBeNull();
    expect(deriveBroadcastPlay(a, a)).toBeNull();
    expect(deriveBroadcastPlay(a, snapshot({ pitchKey: 1, balls: 1 }))).toBeNull();
    expect(deriveBroadcastPlay(a, c)).toBeNull();
    expect(deriveBroadcastPlay(b, a)).toBeNull();
    expect(deriveBroadcastPlay(a, { ...b, gameId: "other-game" })).toBeNull();
    const play = deriveBroadcastPlay(a, b)!;
    expect(play.kind).toBe("ball");
    expect(play.pitchType).toBe("fastball");
    expect(sampleBroadcastPlay(play, 1)).toEqual(sampleBroadcastIdle(b));
  });

  it.each([
    ["Slider — called strike 1.", "called-strike"],
    ["Changeup — swing and a miss — strike 1.", "swinging-strike"],
    ["Fastball — called strike three! He's out!", "strikeout"],
    ["Curveball — foul ball — count stays.", "foul"],
    ["Ground ball to the infield — out at first.", "groundout"],
    ["Ground ball to the infield — double play!", "double-play"],
    ["Ground ball to the infield — fielder's choice.", "fielder-choice"],
    ["Popped it up — that's an out.", "flyout"],
    ["Long fly ball — hauled in at the warning track.", "flyout"],
    ["Sacrifice bunt! Runner(s) advance.", "groundout"],
    ["Safe! Steal successful!", "steal"],
    ["Caught stealing!", "caught-stealing"],
  ])("maps %s to %s", (line, kind) => {
    const play = deriveBroadcastPlay(snapshot(), snapshot({ pitchKey: 1 }, [line]))!;
    expect(play.kind).toBe(kind);
  });

  it.each([
    [Hit.Single, "single", [1, 0, 0]],
    [Hit.Double, "double", [0, 1, 0]],
    [Hit.Triple, "triple", [0, 0, 1]],
    [Hit.Homerun, "home-run", [0, 0, 0]],
    [Hit.Walk, "walk", [1, 0, 0]],
  ] as const)(
    "honors structured hit result %s and settles on authoritative occupancy",
    (event, kind, baseLayout) => {
      const before = snapshot();
      const id = before.players.find((p) => p.role === "batter")!.id;
      const after = snapshot(
        {
          pitchKey: 1,
          batterIndex: [1, 0],
          baseLayout: [...baseLayout],
          baseRunnerIds: [
            baseLayout[0] ? id : null,
            baseLayout[1] ? id : null,
            baseLayout[2] ? id : null,
          ],
          playLog: [
            {
              inning: 1,
              half: 0,
              batterNum: 1,
              playerId: id,
              team: 0,
              event,
              runs: event === Hit.Homerun ? 1 : 0,
            },
          ],
          score: [event === Hit.Homerun ? 1 : 0, 0],
        },
        ["Hit result"],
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
    },
  );

  it("shortens or skips presentation at fast autoplay speeds", () => {
    expect(broadcastPlayDuration(0)).toBe(0);
    expect(broadcastPlayDuration(150)).toBe(0);
    expect(broadcastPlayDuration(700)).toBeLessThan(broadcastPlayDuration(1200));
  });
});

describe("adapter edge cases", () => {
  it("recognizes ball four despite the current simulation's double pitchKey increment", () => {
    const before = snapshot({ balls: 3, pitchKey: 5 }, ["Fastball — ball 3."]);
    const id = before.players.find((p) => p.role === "batter")!.id;
    const after = snapshot(
      {
        pitchKey: 7,
        batterIndex: [1, 0],
        baseLayout: [1, 0, 0],
        baseRunnerIds: [id, null, null],
        playLog: [
          { inning: 1, half: 0, batterNum: 1, playerId: id, team: 0, event: Hit.Walk, runs: 0 },
        ],
      },
      ["Slider — ball four — take your base!", "Fastball — ball 3."],
    );
    const play = deriveBroadcastPlay(before, after);
    expect(play?.kind).toBe("walk");
    expect(play?.pitchType).toBe("slider");
    expect(
      deriveBroadcastPlay(before, {
        ...after,
        log: ["Unknown batched event", "Fastball — ball 3."],
      }),
    ).toBeNull();
  });

  it("renders an inning-ending strikeout with the original pitcher and batter, then settles teams", () => {
    const before = snapshot({ outs: 2, strikes: 2 });
    const after = snapshot({ pitchKey: 1, atBat: 1 }, [
      "home are now up to bat!",
      "Fastball — swing and a miss — strike three! He's out!",
    ]);
    const play = deriveBroadcastPlay(before, after)!;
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
      const before = snapshot({ baseLayout: [1, 0, 0], baseRunnerIds: [runner, null, null] });
      const success = kind === "steal";
      const after = snapshot(
        {
          pitchKey: 1,
          baseLayout: success ? [0, 1, 0] : [0, 0, 0],
          baseRunnerIds: success ? [null, runner, null] : [null, null, null],
        },
        [success ? "Safe! Steal successful!" : "Caught stealing!", "Steal attempt from 1st..."],
      );
      const play = deriveBroadcastPlay(before, after)!;
      const frame = sampleBroadcastPlay(play, 0.82);
      const player = frame.players.find((p) => p.id === runner)!;
      expect(play.stealBase).toBe(2);
      expect(frame.ball[2]).toBeGreaterThan(20);
      if (success) expect(Math.abs(player.position[0])).toBeLessThan(0.1);
      else expect(player.position[0]).toBeGreaterThan(1);
    },
  );

  it("does not mistake team labels containing baseball words for official outcome narration", () => {
    const before = snapshot();
    const after = snapshot({ pitchKey: 1, atBat: 1 }, ["double play are now up to bat!"]);
    const play = deriveBroadcastPlay(before, after)!;
    expect(play.kind).toBe("other");
    expect(sampleBroadcastPlay(play, 0.5)).toEqual(sampleBroadcastIdle(after));
  });

  it("uses a slower broadcast interval if supplied, never exceeding 4.2 seconds", () => {
    expect(broadcastPlayDuration(4500)).toBe(4200);
    expect(broadcastPlayDuration(Infinity)).toBe(0);
  });
});
