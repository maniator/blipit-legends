import {
  type BroadcastPlay,
  broadcastPlayDuration,
  type BroadcastSnapshot,
  fieldTransitionDuration,
} from "@feat/gameplay/broadcast/model";
import { describe, expect, it } from "vitest";

import { PlaybackClock } from "./playback";

const snapshot = {} as BroadcastSnapshot;
const play = { eventKey: "one", kind: "ball" } as BroadcastPlay;
const other = { eventKey: "two", kind: "home-run" } as BroadcastPlay;

describe("presentation clock", () => {
  it.each(["flyout", "caught-stealing"] as const)(
    "holds the original half from the %s ruling through the last changeover frame",
    (kind) => {
      const clock = new PlaybackClock();
      const play = {
        ...other,
        kind,
        halfChanged: true,
        stealBase: 2,
        before: { ...snapshot, outs: 2, score: [3, 0] },
        after: { ...snapshot, outs: 0, score: [3, 0] },
      } as BroadcastPlay;
      const state = {
        snapshot,
        play,
        speed: 6500,
        paused: false,
        transition: {
          kind: "changeover" as const,
          snapshot,
          play,
          seventhInningStretch: kind === "flyout",
          extraInnings: false,
        },
      };
      const duration = fieldTransitionDuration(state.speed, state.transition);
      clock.update(state);
      clock.progress = 0.99;
      expect(clock.takeVisibleResult()).toBe("two");
      clock.progress = 1;
      expect(clock.takeOutcome(1)).toBeUndefined();
      clock.update({ ...state, paused: true });
      clock.tick(duration);
      expect(clock.takeOutcome(1)).toBeUndefined();
      clock.update(state);
      clock.tick(duration - 1);
      expect(clock.takeOutcome(1)).toBeUndefined();
      expect(clock.takeVisibleResult()).toBeUndefined();
      clock.tick(2);
      expect(clock.takeOutcome(1)).toBe("two");
      expect(clock.takeCompletion()).toBe("two");
      expect(clock.takeOutcome(1)).toBeUndefined();

      // A dropped frame can go directly from the flight to the first
      // changeover frame. The held ruling must still be available once.
      const late = new PlaybackClock();
      late.update(state);
      late.progress = 1;
      expect(late.takeVisibleResult()).toBe("two");
      expect(late.takeVisibleResult()).toBeUndefined();
      expect(late.takeOutcome(1)).toBeUndefined();
      late.finish();
      expect(late.takeOutcome(1)).toBe("two");
    },
  );
  it("calls the third out on the catch while the fielder recovers before the teams change", () => {
    const clock = new PlaybackClock();
    const catchPlay = {
      ...other,
      kind: "flyout",
      halfChanged: true,
      before: { ...snapshot, outs: 2, score: [3, 0] },
      after: { ...snapshot, outs: 0, score: [3, 0] },
    } as BroadcastPlay;
    const frame = { snapshot, play: catchPlay, speed: 6500, paused: false };
    clock.update(frame);
    clock.progress = 0.6699;
    expect(clock.takeVisibleResult()).toBeUndefined();
    clock.progress = 0.67;
    expect(clock.takeVisibleResult()).toBeUndefined();
    clock.progress = 0.68499;
    expect(clock.takeVisibleResult()).toBeUndefined();
    clock.progress = 0.685;
    expect(clock.takeVisibleResult()).toBe("two");
    expect(clock.takeOutcome(1)).toBeUndefined();
    clock.update({ ...frame, paused: true });
    expect(clock.takeVisibleResult()).toBeUndefined();
    clock.finish();
    expect(clock.takeOutcome(1)).toBe("two");
    expect(clock.takeOutcome(1)).toBeUndefined();
    clock.update({
      ...frame,
      play: { ...catchPlay, eventKey: "changed", after: { ...catchPlay.after, score: [4, 0] } },
    });
    clock.progress = 0.78;
    expect(clock.takeVisibleResult()).toBeUndefined();
  });
  it("calls a walk-off homer at the wall and holds the final score until home", () => {
    const clock = new PlaybackClock();
    const state = { snapshot, play: { ...other, walkOff: true }, speed: 6500, paused: false };
    clock.update(state);
    clock.progress = 0.669;
    expect(clock.takeVisibleResult()).toBeUndefined();
    clock.progress = 0.67;
    expect(clock.takeVisibleResult()).toBe("two");
    expect(clock.takeOutcome(1)).toBeUndefined();
    clock.update({ ...state, paused: true });
    expect(clock.takeVisibleResult()).toBeUndefined();
    clock.finish();
    expect(clock.takeVisibleResult()).toBeUndefined();
    expect(clock.takeOutcome(1)).toBe("two");
    clock.update({ ...state, play: { ...other, eventKey: "skip" } });
    clock.finish();
    expect(clock.takeVisibleResult()).toBeUndefined();
    clock.update({ ...state, play: { ...other, kind: "flyout", eventKey: "out" } });
    clock.progress = 0.7;
    expect(clock.takeVisibleResult()).toBeUndefined();
  });
  it("takes the latest authoritative sequence without any queue or stale completion", () => {
    const clock = new PlaybackClock();
    clock.update({ snapshot, play, speed: 700, paused: false });
    clock.tick(30);
    expect(clock.progress).toBeGreaterThan(0);
    clock.update({ snapshot, play: other, speed: 700, paused: false });
    expect(clock.progress).toBe(0);
    expect(clock.current?.play).toBe(other);
    expect(clock.takeCompletion()).toBeUndefined();
    clock.tick(700);
    expect(clock.takeCompletion()).toBe("two");
    expect(clock.takeCompletion()).toBeUndefined();
  });

  it("does not restart a play on a settings-only update", () => {
    const clock = new PlaybackClock();
    clock.update({ snapshot, play, speed: 700, paused: false });
    clock.tick(30);
    const prior = clock.progress;
    clock.update({ snapshot, play, speed: 700, paused: false });
    expect(clock.progress).toBe(prior);
  });

  it.each([700, 6500])("freezes at pace %i when paused and resumes without rewinding", (speed) => {
    const clock = new PlaybackClock();
    clock.update({ snapshot, play, speed, paused: false });
    clock.tick(200);
    const beforePause = clock.progress;
    clock.update({ snapshot, play, speed, paused: true });
    clock.tick(1000);
    expect(clock.animating).toBe(false);
    expect(clock.progress).toBe(beforePause);
    expect(clock.takeCompletion()).toBeUndefined();
    clock.update({ snapshot, play, speed, paused: false });
    clock.tick(30);
    expect(clock.animating).toBe(true);
    expect(clock.progress).toBeGreaterThan(beforePause);
    clock.update({ snapshot, play, speed, paused: true });
    clock.update({ snapshot, play: other, speed, paused: true });
    expect(clock.progress).toBe(0);
    expect(clock.animating).toBe(true);
    clock.tick(broadcastPlayDuration(speed, other));
    expect(clock.takeCompletion()).toBe("two");
  });

  it("settles at Instant, reduced motion and on explicit skip, acknowledging only once", () => {
    const clock = new PlaybackClock();
    clock.update({ snapshot, play, speed: 0, paused: false });
    expect(clock.progress).toBe(1);
    expect(clock.takeCompletion()).toBe("one");
    expect(clock.takeCompletion()).toBeUndefined();
    clock.update({ snapshot, play: other, speed: 6500, paused: false });
    clock.finish();
    expect(clock.progress).toBe(1);
    expect(clock.takeCompletion()).toBe("two");
    clock.update({ snapshot, play: { ...play, eventKey: "three" }, speed: 6500, paused: false });
    clock.tick(10, true);
    expect(clock.progress).toBe(1);
    expect(clock.takeCompletion()).toBe("three");
    expect(clock.takeCompletion()).toBeUndefined();
  });

  it.each([700, 1200, 2200, 6500, 9000])(
    "completes a routine and complex play naturally at pace %i",
    (speed) => {
      const clock = new PlaybackClock();
      for (const event of [play, other]) {
        const duration = broadcastPlayDuration(speed, event);
        clock.update({ snapshot, play: event, speed, paused: false });
        clock.tick(duration - 1);
        expect(clock.progress).toBeLessThan(1);
        expect(clock.takeCompletion()).toBeUndefined();
        clock.tick(2);
        expect(clock.progress).toBe(1);
        expect(clock.takeCompletion()).toBe(event.eventKey);
        expect(clock.takeCompletion()).toBeUndefined();
      }
    },
  );

  it("changes speed mid-play without replaying contact and settles when accelerated to Instant", () => {
    const clock = new PlaybackClock();
    clock.update({ snapshot, play: other, speed: 6500, paused: false });
    clock.tick(2000);
    const prior = clock.progress;
    clock.update({ snapshot, play: other, speed: 9000, paused: false });
    expect(clock.progress).toBe(prior);
    clock.tick(100);
    expect(clock.progress).toBeGreaterThan(prior);
    clock.update({ snapshot, play: other, speed: 0, paused: false });
    expect(clock.takeCompletion()).toBe("two");
    clock.update({ snapshot, play: other, speed: 6500, paused: false });
    expect(clock.progress).toBe(1);
    expect(clock.takeCompletion()).toBeUndefined();
  });

  it("clears a discontinued event on restore without accidentally completing it", () => {
    const clock = new PlaybackClock();
    clock.update({ snapshot, play, speed: 6500, paused: false });
    clock.tick(100);
    clock.update({ snapshot, play: null, speed: 6500, paused: false });
    expect(clock.takeCompletion()).toBeUndefined();
    expect(clock.progress).toBe(1);
  });
});
