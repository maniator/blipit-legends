import {
  SPEED_BROADCAST_FAST,
  SPEED_BROADCAST_NORMAL,
  SPEED_BROADCAST_SLOW,
  SPEED_FAST,
  SPEED_NORMAL,
  SPEED_SLOW,
} from "@feat/gameplay/components/GameControls/constants";
import { createFreshGameState } from "@feat/gameplay/context/initialState";
import type { SimulationEvent, SimulationOutcome } from "@feat/gameplay/context/simulationEvents";
import { expect, it } from "vitest";

import { FLIGHT_END, GLOVE_CLOSE } from "../model/actionClock";
import { broadcastPlayDuration, broadcastProgressAtElapsed } from "../model/play";
import { PITCH_CONTACT } from "../model/trajectory";
import { buildCommentary } from "./plan";

const state = createFreshGameState(["Owls", "Bears"]);
const event = (outcome: SimulationOutcome, pitchKey = 1): SimulationEvent => ({
  before: state,
  after: { ...state, pitchKey, strikes: 1 },
  outcome,
  sequence: pitchKey,
});
const strike = { kind: "called-strike", swung: false } as const;
it.each([SPEED_NORMAL, SPEED_SLOW])("waits for Classic plate contact at %i ms", (speed) => {
  for (const outcome of [strike, { kind: "groundout", contact: "ground" } as const]) {
    expect(buildCommentary([event(outcome)], { speed })?.delayMs).toBeGreaterThanOrEqual(630);
  }
  expect(buildCommentary([event(strike)], { speed })?.delayMs).toBe(630);
  expect(buildCommentary([event({ kind: "walk", intentional: true })], { speed })?.delayMs).toBe(0);
});

it.each([
  [SPEED_NORMAL, SPEED_BROADCAST_NORMAL],
  [SPEED_SLOW, SPEED_BROADCAST_SLOW],
  [SPEED_FAST, SPEED_BROADCAST_FAST],
])("uses the same cadence for Classic %i and Broadcast %i", (classic, broadcast) => {
  for (let index = 1; index < 13; index++) {
    const events = [event(strike, index)];
    const plan = buildCommentary(events, { speed: broadcast });
    const classicPlan = buildCommentary(events, { speed: classic });
    expect(plan?.call).toBe(classicPlan?.call);
    if (plan)
      expect(broadcastProgressAtElapsed(broadcast, strike, plan.delayMs)).toBeCloseTo(
        PITCH_CONTACT,
        3,
      );
  }
});

it("waits for a play to resolve before reporting the result at 3D pace", () => {
  const speed = SPEED_BROADCAST_NORMAL;
  const delay = (outcome: SimulationOutcome) =>
    buildCommentary([event(outcome)], { speed })!.delayMs;
  const progress = (outcome: SimulationOutcome) =>
    broadcastProgressAtElapsed(speed, outcome, delay(outcome));
  expect(delay({ kind: "shift", shifted: true })).toBe(0);
  expect(delay({ kind: "walk", intentional: true })).toBe(0);
  expect(delay({ kind: "single", contact: "line" })).toBeGreaterThan(delay(strike));
  expect(progress({ kind: "steal", targetBase: 2 })).toBeCloseTo(0.85, 3);
  expect(progress({ kind: "double-play", contact: "ground" })).toBeCloseTo(0.955, 3);
  for (const contact of ["pop", "fly", "deep", "line"] as const) {
    const call = progress({ kind: "flyout", contact });
    expect(call).toBeGreaterThan(FLIGHT_END);
    expect(call).toBeCloseTo(FLIGHT_END + GLOVE_CLOSE, 3);
  }
});

it("uses the extended walk-off animation for the winning hit", () => {
  const speed = SPEED_BROADCAST_NORMAL;
  const hit = event({ kind: "single", contact: "line" });
  const before = { ...hit.before, atBat: 1 as const, inning: 9 };
  const after = { ...before, score: [0, 1] as [number, number], gameOver: true };
  const plan = buildCommentary([{ ...hit, before, after }], { speed })!;
  expect(plan.delayMs).toBeGreaterThan(broadcastPlayDuration(speed, hit.outcome));
  expect(plan.delayMs).toBe(broadcastPlayDuration(speed, { ...hit.outcome, walkOff: true }));
});

it("waits for the runner on a non-scoring tag in 3D and keeps Classic on its own clock", () => {
  const fly: SimulationEvent = {
    ...event({ kind: "flyout", contact: "fly", pitchType: "fastball" }),
    before: { ...state, baseLayout: [1, 1, 0] },
    after: { ...state, pitchKey: 1, baseLayout: [1, 0, 1], outs: 1 },
  };
  const held = { ...fly, after: { ...fly.after, baseLayout: fly.before.baseLayout } };
  for (const speed of [SPEED_BROADCAST_FAST, SPEED_BROADCAST_NORMAL, SPEED_BROADCAST_SLOW]) {
    const plan = buildCommentary([fly], { speed })!;
    expect(broadcastProgressAtElapsed(speed, fly.outcome, plan.delayMs)).toBeCloseTo(0.98, 3);
    const ordinary = buildCommentary([held], { speed })!;
    expect(broadcastProgressAtElapsed(speed, held.outcome, ordinary.delayMs)).toBeCloseTo(0.685, 3);
  }
  for (const speed of [SPEED_NORMAL, SPEED_SLOW]) {
    expect(buildCommentary([fly], { speed })!.delayMs).toBe(
      buildCommentary([held], { speed })!.delayMs,
    );
  }
});

it.each([SPEED_BROADCAST_NORMAL, SPEED_BROADCAST_SLOW, SPEED_BROADCAST_FAST])(
  "waits for scoreboard settlement on runs, side changes and finals at %i",
  (speed) => {
    const hit = event({ kind: "home-run", contact: "deep" });
    const out = event({ kind: "strikeout", swung: true });
    const scoring: SimulationEvent = { ...hit, after: { ...hit.after, score: [1, 0] } };
    const nextHalf: SimulationEvent = { ...out, after: { ...out.after, atBat: 1 } };
    const final: SimulationEvent = { ...out, after: { ...out.after, gameOver: true } };
    for (const play of [scoring, nextHalf, final]) {
      expect(buildCommentary([play], { speed })?.delayMs).toBe(
        broadcastPlayDuration(speed, play.outcome),
      );
    }
  },
);
