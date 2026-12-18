import { createFreshGameState } from "@feat/gameplay/context/initialState";
import type { SimulationEvent, SimulationOutcome } from "@feat/gameplay/context/simulationEvents";
import { Hit } from "@shared/constants/hitTypes";
import { expect, it } from "vitest";

import { buildCommentary } from "./plan";

const state = createFreshGameState(["ct_away", "ct_home"], ["Rooks", "Pines"]);
state.lineupOrder = [["a"], ["d"]];
state.playerOverrides = [
  { a: { nickname: "Bea Ford" }, b: { nickname: "Ana Moon" } },
  { d: { nickname: "Jo Hill" } },
];
const studio = { speed: 700, recorded: true, explicit: true };
const radio = { ...studio, style: "radio" as const };
function play(
  outcome: SimulationOutcome,
  after: Partial<typeof state>,
  before: Partial<typeof state> = {},
): SimulationEvent {
  const initial = { ...state, ...before };
  return { outcome, before: initial, after: { ...initial, pitchKey: 11, ...after }, sequence: 1 };
}

it("covers every reachable ball, strike and foul count in radio without dropping the count", () => {
  for (let balls = 0; balls < 4; balls++) {
    for (let strikes = 0; strikes < 3; strikes++) {
      const before = { balls, strikes };
      const pitch = (kind: "ball" | "called-strike" | "swinging-strike" | "foul") =>
        buildCommentary(
          [
            play(
              { kind, swung: kind === "swinging-strike" || kind === "foul" },
              {
                balls: balls + Number(kind === "ball"),
                strikes: Math.min(2, strikes + Number(kind !== "ball")),
              },
              before,
            ),
          ],
          radio,
        );
      if (balls < 3) expect(pitch("ball")?.recordings?.call).toBe(`ball${balls + 1}${strikes}`);
      if (strikes < 2) {
        expect(pitch("called-strike")?.recordings?.call).toBe(`strike${balls}${strikes + 1}`);
        expect(pitch("swinging-strike")?.recordings?.call).toBe(`strike${balls}${strikes + 1}`);
      }
      expect(pitch("foul")?.recordings?.call).toBe(
        `${strikes === 2 ? "alive" : "foul"}${balls}${Math.min(strikes + 1, 2)}`,
      );
    }
  }
});

it("voices a real substitution and distinguishes the batter from an unrelated lineup edit", () => {
  const change = {
    kind: "substitution",
    team: 0,
    substitution: "batter",
    playerInId: "b",
    playerOutId: "a",
  } as const;
  const event = play(change, { lineupOrder: [["b"], ["d"]] });
  for (const options of [studio, radio]) {
    const dynamic = buildCommentary([event], { ...options, noDeviceVoices: false })!;
    expect(dynamic.call).toMatch(/Ana Moon.*Bea Ford/);
    expect(dynamic.recordings).toBeUndefined();
  }
  const offline = { ...studio, noDeviceVoices: true };
  const current = buildCommentary([event], offline)!;
  expect(current.recordings?.call).toBe("pinchHitter");
  expect(current.call).toMatch(/Ana Moon.*Bea Ford/);
  expect(current.recordings?.detail).toMatch(/Ana Moon/);
  expect(buildCommentary([play(change, {})], offline)?.recordings).toBeUndefined();
  expect(buildCommentary([play(change, {}, { atBat: 1 })], offline)?.recordings?.call).toBe(
    "defenseChange",
  );
  const runner = play(
    change,
    { baseRunnerIds: ["b", null, null] },
    { baseLayout: [1, 0, 0], baseRunnerIds: ["a", null, null] },
  );
  expect(buildCommentary([runner], offline)?.recordings?.call).toBe("pinchRunner");
  expect(
    buildCommentary([play({ ...change, substitution: "pitcher" }, {})], offline)?.recordings?.call,
  ).toBe("newArm");
});

it("holds the big home run call for late leverage and preserves the final score", () => {
  const homer = { kind: "home-run", contact: "deep" } as const;
  const late = play(homer, { score: [3, 2] }, { inning: 9, score: [2, 2] });
  expect(buildCommentary([late], studio)?.recordings?.call).toBe("lateSolo");
  const walkoff = play(
    homer,
    { score: [2, 3], gameOver: true },
    { inning: 9, atBat: 1, score: [2, 2] },
  );
  const end = buildCommentary([walkoff], studio)!;
  expect(end.recordings?.call).toBe("walkOffHomer");
  expect(end.recordings?.detail).toMatch(/Pines.*three to two/);
  expect(end.call).toMatch(/walk-off/);
  const lastOut = play(
    { kind: "strikeout", swung: true },
    { gameOver: true },
    { atBat: 1, inning: 9, score: [2, 1], outs: 2 },
  );
  expect(buildCommentary([lastOut], studio)?.recordings?.call).toBe("finalOut");
  expect(buildCommentary([lastOut], studio)?.recordings?.detail).toMatch(/strike three.*Rooks/i);
});

it("uses a walk callback only when the same runner is still on first and there were no intervening outs", () => {
  const event = play(
    { kind: "ball", swung: false },
    { balls: 1 },
    {
      baseLayout: [1, 0, 0],
      baseRunnerIds: ["w", null, null],
      playLog: [
        { team: 0, half: 0, inning: 1, batterNum: 1, playerId: "w", runs: 0, event: Hit.Walk },
      ],
    },
  );
  expect(buildCommentary([event], studio)?.recordings?.analysis).toBe("runnerOn");
  event.before.outs = 1;
  expect(buildCommentary([event], studio)?.recordings?.analysis).not.toBe("runnerOn");
  event.before.outs = 0;
  event.before.baseRunnerIds[0] = "x";
  expect(buildCommentary([event], studio)?.recordings?.analysis).not.toBe("runnerOn");
});
