import type { BroadcastPlay, BroadcastSnapshot } from "@feat/gameplay/broadcast/model";
import { describe, expect, it } from "vitest";

import { PlaybackClock } from "./playback";

const snapshot = {} as BroadcastSnapshot;
const play = { eventKey: "one" } as BroadcastPlay;
const other = { eventKey: "two" } as BroadcastPlay;

describe("presentation clock", () => {
  it("takes the latest authoritative sequence without any queue", () => {
    const clock = new PlaybackClock();
    clock.update({ snapshot, play, speed: 700, paused: false });
    clock.tick(30);
    expect(clock.progress).toBeGreaterThan(0);
    clock.update({ snapshot, play: other, speed: 700, paused: false });
    expect(clock.progress).toBe(0);
    expect(clock.current?.play).toBe(other);
  });

  it("does not restart a play on a settings-only update", () => {
    const clock = new PlaybackClock();
    clock.update({ snapshot, play, speed: 700, paused: false });
    clock.tick(30);
    const prior = clock.progress;
    clock.update({ snapshot, play, speed: 700, paused: false });
    expect(clock.progress).toBe(prior);
  });

  it("settles a paused game and plays a manually advanced pitch", () => {
    const clock = new PlaybackClock();
    clock.update({ snapshot, play, speed: 700, paused: false });
    clock.tick(20);
    clock.update({ snapshot, play, speed: 700, paused: true });
    expect(clock.progress).toBe(1);
    clock.update({ snapshot, play: other, speed: 700, paused: true });
    expect(clock.progress).toBe(0);
    clock.tick(30);
    expect(clock.progress).toBeGreaterThan(0);
  });

  it("snaps at instant speed, reduced motion and when hidden", () => {
    const clock = new PlaybackClock();
    clock.update({ snapshot, play, speed: 0, paused: false });
    expect(clock.progress).toBe(1);
    clock.update({ snapshot, play: other, speed: 1200, paused: false });
    clock.finish();
    expect(clock.progress).toBe(1);
    clock.update({ snapshot, play, speed: 1200, paused: false });
    clock.tick(10, true);
    expect(clock.progress).toBe(1);
  });
});
