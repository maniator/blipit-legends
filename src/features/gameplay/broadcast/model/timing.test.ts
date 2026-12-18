import type { SimulationOutcome } from "@feat/gameplay/context/simulationEvents";
import { describe, expect, it } from "vitest";

import {
  broadcastElapsedAtProgress,
  broadcastOutcomeDelay,
  broadcastOutcomeProgress,
  broadcastPlayDuration,
  broadcastProgressAtElapsed,
  broadcastRevealProgress,
  type BroadcastTimingOutcome,
} from "./play";
import { PITCH_CONTACT, RELEASE } from "./trajectory";

const outcomes = [
  { kind: "ball", swung: false },
  { kind: "called-strike", swung: false },
  { kind: "swinging-strike", swung: true },
  { kind: "strikeout", swung: true },
  { kind: "foul", swung: true },
  { kind: "walk", intentional: false },
  { kind: "walk", intentional: true },
  { kind: "single", contact: "ground" },
  { kind: "double", contact: "line" },
  { kind: "triple", contact: "fly" },
  { kind: "home-run", contact: "deep" },
  { kind: "groundout", contact: "ground", forceBase: 1 },
  { kind: "flyout", contact: "deep" },
  { kind: "double-play", contact: "ground", forceBase: 2 },
  { kind: "fielder-choice", contact: "ground", forceBase: 3 },
  { kind: "steal", targetBase: 2 },
  { kind: "caught-stealing", targetBase: 3 },
  { kind: "shift", shifted: true },
  { kind: "substitution", team: 0, playerInId: "new", playerOutId: "old", substitution: "pitcher" },
] satisfies SimulationOutcome[];

describe("shared event pacing", () => {
  it("preserves historic accelerated clips and Instant at every complexity", () => {
    for (const outcome of outcomes) {
      for (const speed of [0, 150]) {
        expect(broadcastPlayDuration(speed, outcome)).toBe(0);
        expect(broadcastOutcomeDelay(speed, outcome)).toBe(0);
        expect(broadcastProgressAtElapsed(speed, outcome, 0)).toBe(1);
      }
      for (const speed of [700, 1200, 2200]) {
        expect(broadcastPlayDuration(speed, outcome)).toBe(speed * 0.96);
      }
    }
  });

  it.each([6500, 9000])("varies realistic pace %i by baseball event complexity", (speed) => {
    const duration = (kind: BroadcastTimingOutcome["kind"]) =>
      broadcastPlayDuration(speed, { kind });
    expect(duration("ball")).toBeLessThan(duration("strikeout"));
    expect(duration("strikeout")).toBeLessThan(duration("single"));
    expect(duration("single")).toBeLessThan(duration("double"));
    expect(duration("double")).toBeLessThan(duration("triple"));
    expect(duration("single")).toBeLessThan(duration("double-play"));
    expect(duration("home-run")).toBeGreaterThan(duration("triple"));
    expect(broadcastPlayDuration(speed, { kind: "single", walkOff: true })).toBeGreaterThan(
      duration("single"),
    );
  });

  it("keeps a physical pitching window independent of the post-contact play duration", () => {
    for (const kind of ["ball", "double-play", "home-run"] as const) {
      expect(broadcastElapsedAtProgress(6500, { kind }, RELEASE)).toBeCloseTo(1100);
      expect(broadcastElapsedAtProgress(6500, { kind }, PITCH_CONTACT)).toBeCloseTo(1550);
      expect(broadcastElapsedAtProgress(9000, { kind }, PITCH_CONTACT)).toBeCloseTo(1550);
    }
    expect(broadcastOutcomeDelay(6500, { kind: "called-strike" })).toBe(1550);
    expect(broadcastOutcomeDelay(6500, { kind: "steal" })).toBeGreaterThan(1550);
    expect(broadcastOutcomeDelay(6500, { kind: "walk", intentional: true })).toBe(0);
    expect(broadcastOutcomeDelay(6500, { kind: "shift" })).toBe(0);
  });

  it("preserves real-time release, swing, fielding and recovery in both live broadcast speeds", () => {
    for (const outcome of outcomes) {
      for (const pitchType of ["fastball", "changeup", "slider", "curveball"] as const) {
        const play = { ...outcome, pitchType };
        for (const progress of [0.08, RELEASE, 0.32, PITCH_CONTACT, 0.49, 0.77, 1]) {
          const time = broadcastElapsedAtProgress(6500, play, progress);
          expect(broadcastProgressAtElapsed(9000, play, time)).toBeCloseTo(progress);
        }
      }
    }
  });

  it("holds scores, inning transitions and final results until the settled frame", () => {
    for (const facts of [
      { scoreChanged: true },
      { halfChanged: true },
      { gameOver: true },
      { walkOff: true },
    ]) {
      const outcome = { kind: "home-run" as const, ...facts };
      expect(broadcastOutcomeProgress(outcome)).toBe(0.67);
      expect(broadcastRevealProgress(outcome)).toBe(1);
      expect(broadcastOutcomeDelay(6500, outcome)).toBe(broadcastPlayDuration(6500, outcome));
    }
  });

  it("aligns shared commentary result timing and normalized physical events", () => {
    for (const speed of [700, 1200, 2200, 6500, 9000]) {
      for (const outcome of outcomes) {
        const duration = broadcastPlayDuration(speed, outcome);
        for (const progress of [0, 0.08, RELEASE, 0.25, PITCH_CONTACT, 0.67, 0.82, 0.98, 1]) {
          const elapsed = broadcastElapsedAtProgress(speed, outcome, progress);
          expect(broadcastProgressAtElapsed(speed, outcome, elapsed)).toBeCloseTo(progress);
        }
        expect(broadcastElapsedAtProgress(speed, outcome, 1)).toBeCloseTo(duration);
        expect(broadcastOutcomeDelay(speed, outcome)).toBe(
          Math.round(broadcastElapsedAtProgress(speed, outcome, broadcastOutcomeProgress(outcome))),
        );
      }
    }
  });
});
