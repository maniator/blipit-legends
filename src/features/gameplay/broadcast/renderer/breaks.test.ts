import {
  type BroadcastFrame,
  broadcastPlayDuration,
  createBroadcastSnapshot,
  createFieldTransition,
  fieldTransitionDuration,
} from "@feat/gameplay/broadcast/model";
import { BroadcastPacer, introductionKey } from "@feat/gameplay/broadcast/model/pacing";
import { game, sequence } from "@feat/gameplay/broadcast/model/transitionFixtures.testHelpers";
import { describe, expect, it, vi } from "vitest";

import { flightObservation, timedFlightCall } from "./cueDirector";
import { PlaybackClock } from "./playback";

const seventh = sequence(
  { ...game, inning: 7, outs: 2 },
  { ...game, inning: 7, atBat: 1, pitchKey: 99 },
);
const state = {
  snapshot: seventh.snapshot,
  play: seventh.play!,
  transition: seventh,
  speed: 6500,
  paused: false,
};

describe("live inning changes", () => {
  it("reveals the out before entering the stretch and completes only after the new side takes the field", () => {
    const clock = new PlaybackClock();
    clock.update(state);
    const length = broadcastPlayDuration(6500, state.play);
    clock.tick(length - 5);
    expect(clock.takeOutcome(1)).toBeUndefined();
    expect(clock.transition).toBeUndefined();
    clock.tick(10);
    expect(clock.takeOutcome(1)).toBe(state.play.eventKey);
    expect(clock.takeCompletion()).toBeUndefined();
    expect(clock.transition?.seventhInningStretch).toBe(true);
    clock.tick(9000);
    expect(clock.transitionProgress).toBeCloseTo(0.5);
    clock.update({ ...state, paused: true });
    clock.tick(50000);
    expect(clock.transitionProgress).toBeCloseTo(0.5);
    clock.update({ ...state, speed: 9000 });
    clock.tick(fieldTransitionDuration(9000, seventh) / 2 + 1);
    expect(clock.takeCompletion()).toBe(state.play.eventKey);
    expect(clock.takeOutcome(1)).toBeUndefined();
    clock.update(state);
    expect(clock.animating).toBe(false);
    expect(clock.takeCompletion()).toBeUndefined();
  });

  it.each(["skip", "reduced", "fast", "instant", "restore"])(
    "retires a cut on %s without restarting",
    (cause) => {
      const clock = new PlaybackClock();
      clock.update(state);
      clock.tick(broadcastPlayDuration(6500, state.play) + 1);
      if (cause === "skip") clock.finish();
      if (cause === "reduced") clock.tick(33, true);
      if (cause === "fast" || cause === "instant")
        clock.update({ ...state, speed: cause === "fast" ? 2200 : 0 });
      if (cause === "restore") clock.update({ ...state, transition: null, play: null });
      expect(clock.transition).toBeUndefined();
      expect(clock.animating).toBe(false);
      expect(clock.takeCompletion()).toBe(cause === "restore" ? undefined : state.play.eventKey);
    },
  );

  it("introduces a fresh park once, without announcing an outcome or inventing a pitch", () => {
    const snapshot = createBroadcastSnapshot({ ...game, pitchKey: 0 });
    const clock = new PlaybackClock();
    const pacer = new BroadcastPacer();
    const key = introductionKey(snapshot);
    expect(pacer.introduce(key)).toBe(true);
    clock.update({
      snapshot,
      play: null,
      transition: createFieldTransition(snapshot),
      speed: 6500,
      paused: false,
    });
    expect(clock.transition?.kind).toBe("pregame");
    expect(clock.takeOutcome(0)).toBeUndefined();
    clock.tick(4600);
    expect(clock.takeCompletion()).toBeUndefined();
    clock.tick(7900);
    expect(clock.takeCompletion()).toBe(key);
    pacer.setReady(false);
    pacer.setReady(true);
    expect(pacer.introduce(key)).toBe(false);
  });

  it("bounds a long play and its changeover separately and ignores repeated or stale cuts", () => {
    let now = 0;
    const expire = vi.fn();
    const pacer = new BroadcastPacer(
      () => now,
      () => false,
    );
    pacer.setReady(true);
    pacer.begin("hit", 350, expire, true);
    expect(pacer.hasStadiumMusic()).toBe(true);
    now = 29000;
    pacer.beginBreak("hit");
    now = 36000;
    pacer.beginBreak("hit");
    pacer.beginBreak("older");
    expect(pacer.remaining()).toBeGreaterThan(0);
    expect(expire).not.toHaveBeenCalled();
    now = 64001;
    pacer.remaining();
    expect(expire).toHaveBeenCalledOnce();
    expect(pacer.hasStadiumMusic()).toBe(false);
  });
});

it("only describes visible trajectories and makes no prediction before contact or on reset", () => {
  const flight: BroadcastFrame = { ball: [12, 19, 46], phase: "field", players: [] };
  expect(flightObservation(flight, 0.2)).toBeUndefined();
  expect(flightObservation(flight, 0.57)).toBe("deepFlight");
  expect(flightObservation({ ...flight, ball: [3, 16, 54] }, 0.53)).toBe("deepCenter");
  expect(flightObservation({ ...flight, ball: [31, 16, 54] }, 0.53)).toBe("deepLeft");
  expect(flightObservation({ ...flight, ball: [-31, 16, 54] }, 0.53)).toBe("deepRight");
  expect(flightObservation({ ...flight, ball: [31, 16, 54] }, 0.67)).toBeUndefined();
  expect(flightObservation({ ...flight, ball: [22, 5, 44] }, 0.6)).toBe("inTheGap");
  expect(flightObservation({ ...flight, ball: [56, 18, 36] }, 0.57)).toBeUndefined();
  expect(flightObservation({ ...flight, phase: "reset" }, 0.57)).toBeUndefined();
});

it("leaves enough air for the recorded flight call before the result, including at slow speed", () => {
  const flight: BroadcastFrame = { ball: [12, 19, 46], phase: "field", players: [] };
  const fly = { ...state.play, kind: "flyout", contact: "fly" } as const;
  expect(timedFlightCall(flight, 0.63, fly, 6500)).toBeUndefined();
  for (const speed of [6500, 9000]) {
    expect(timedFlightCall(flight, 0.51, { ...fly, contact: "deep" }, speed)).toBe("deepFlight");
    expect(timedFlightCall(flight, 0.61, fly, speed)).toBeUndefined();
  }
  expect(timedFlightCall({ ...flight, ball: [22, 5, 44] }, 0.51, fly, 6500)).toBe("inTheGap");
});
