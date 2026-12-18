import { describe, expect, it, vi } from "vitest";

import { BROADCAST_REALISTIC_PACE_MS, BROADCAST_SLOW_PACE_MS } from "../pacingConstants";
import { BroadcastPacer, broadcastRest } from "./pacing";
import type { BroadcastPlay } from "./types";

function harness() {
  let time = 0;
  let hidden = false;
  const pacer = new BroadcastPacer(
    () => time,
    () => hidden,
  );
  const advance = (ms: number) => {
    time += ms;
  };
  return {
    pacer,
    advance,
    setHidden: (value: boolean) => {
      hidden = value;
    },
  };
}

describe("BroadcastPacer", () => {
  it("bounds Classic music independently of 3D readiness and releases it on hide or disposal", () => {
    const { pacer, advance, setHidden } = harness();
    expect(pacer.classicMusicRemaining()).toBe(0);
    pacer.setStadiumMixer(true);
    expect(pacer.hasStadiumMusic()).toBe(true);
    pacer.holdClassicMusic(50_000);
    expect(pacer.classicMusicRemaining()).toBe(100);
    advance(9993);
    expect(pacer.classicMusicRemaining()).toBe(7);
    advance(7);
    expect(pacer.classicMusicRemaining()).toBe(0);
    pacer.holdClassicMusic(1200);
    setHidden(true);
    expect(pacer.classicMusicRemaining()).toBe(0);
    setHidden(false);
    pacer.holdClassicMusic(Infinity);
    expect(pacer.classicMusicRemaining()).toBe(0);
    pacer.holdClassicMusic(9000);
    pacer.setStadiumMixer(false);
    expect(pacer.hasStadiumMusic()).toBe(false);
    expect(pacer.classicMusicRemaining()).toBe(0);
  });

  it("waits for readiness, a single matching completed frame, and natural rest", () => {
    const { pacer, advance } = harness();
    const expire = vi.fn();
    advance(2000);
    expect(pacer.remaining()).toBeGreaterThan(0);
    pacer.setReady(true);
    advance(500);
    expect(pacer.remaining()).toBe(0);
    pacer.requested();
    expect(pacer.remaining()).toBeGreaterThan(0);
    pacer.begin("game:2", 1250, expire);
    advance(11_000);
    pacer.complete("game:1");
    expect(pacer.remaining()).toBeGreaterThan(0);
    pacer.complete("game:2");
    advance(1249);
    expect(pacer.remaining()).toBe(1);
    advance(1);
    expect(pacer.remaining()).toBe(0);
    expect(expire).not.toHaveBeenCalled();
  });

  it("preserves pause time and releases a manually played sequence only after its rest", () => {
    const { pacer, advance } = harness();
    const expire = vi.fn();
    pacer.setReady(true);
    pacer.begin("first", 650, expire);
    advance(2000);
    pacer.setPaused(true);
    advance(50_000);
    expect(pacer.remaining()).toBeGreaterThan(0);
    expect(expire).not.toHaveBeenCalled();
    pacer.begin("manual", 650, expire);
    advance(4000);
    pacer.complete("manual");
    advance(10_000);
    pacer.setPaused(false);
    expect(pacer.remaining()).toBeGreaterThan(0);
    advance(650);
    expect(pacer.remaining()).toBe(0);
  });

  it("skips only the matching play without advancing until its final frame", () => {
    const { pacer } = harness();
    pacer.setReady(true);
    pacer.begin("second", 5000, vi.fn());
    pacer.skip("first");
    pacer.complete("first");
    expect(pacer.remaining()).toBeGreaterThan(0);
    pacer.skip("second");
    expect(pacer.remaining()).toBeGreaterThan(0);
    pacer.complete("second");
    expect(pacer.remaining()).toBe(0);
  });

  it("is bounded on an interrupted frame and ignores stale completions after switching modes", () => {
    const { pacer, advance, setHidden } = harness();
    const expire = vi.fn();
    pacer.setReady(true);
    pacer.begin("stalled", 650, expire);
    setHidden(true);
    advance(40_000);
    expect(pacer.remaining()).toBeGreaterThan(0);
    expect(expire).not.toHaveBeenCalled();
    setHidden(false);
    expect(pacer.remaining()).toBeGreaterThan(0);
    expect(expire).toHaveBeenCalledTimes(1);
    advance(250);
    expect(pacer.remaining()).toBe(0);
    pacer.setReady(false);
    pacer.complete("stalled");
    expect(pacer.remaining()).toBeGreaterThan(0);
    pacer.setReady(true);
    advance(500);
    expect(pacer.remaining()).toBe(0);
    expect(expire).toHaveBeenCalledTimes(1);
  });

  it("distinguishes routine pitches, at-bats, inning changes, and final plays", () => {
    const p = {
      before: { players: [{ role: "batter", id: "a" }] },
      after: { players: [{ role: "batter", id: "a" }], gameOver: false },
      halfChanged: false,
    } as BroadcastPlay;
    expect(broadcastRest(p, BROADCAST_REALISTIC_PACE_MS)).toBe(650);
    expect(broadcastRest(p, BROADCAST_SLOW_PACE_MS)).toBe(
      650 + BROADCAST_SLOW_PACE_MS - BROADCAST_REALISTIC_PACE_MS,
    );
    expect(
      broadcastRest({ ...p, after: { ...p.after, players: [] } }, BROADCAST_REALISTIC_PACE_MS),
    ).toBe(1250);
    expect(broadcastRest({ ...p, halfChanged: true }, BROADCAST_REALISTIC_PACE_MS)).toBe(2400);
    expect(
      broadcastRest({ ...p, after: { ...p.after, gameOver: true } }, BROADCAST_REALISTIC_PACE_MS),
    ).toBe(0);
  });
});

describe("outcome subscriptions", () => {
  it("only releases the matching outcome once, including a subscriber arriving after the drawn frame", () => {
    const { pacer } = harness();
    pacer.setReady(true);
    pacer.begin("game:36", 650, vi.fn());
    const first = vi.fn();
    const canceled = vi.fn();
    const stale = vi.fn();
    pacer.waitForOutcome("game:36", first);
    const unsubscribe = pacer.waitForOutcome("game:36", canceled);
    unsubscribe();
    pacer.waitForOutcome("game:35", stale);
    expect(stale).toHaveBeenCalledExactlyOnceWith(true);
    pacer.reveal("game:35");
    expect(first).not.toHaveBeenCalled();
    pacer.reveal("game:36");
    pacer.reveal("game:36");
    pacer.complete("game:36");
    expect(first).toHaveBeenCalledExactlyOnceWith(false);
    expect(canceled).not.toHaveBeenCalled();
    const late = vi.fn();
    pacer.waitForOutcome("game:36", late);
    expect(late).toHaveBeenCalledExactlyOnceWith(false);
  });

  it("reports a watchdog-expired or explicitly skipped outcome as skipped and clears old observers", () => {
    const { pacer, advance } = harness();
    pacer.setReady(true);
    const stale = vi.fn();
    pacer.begin("older", 650, vi.fn());
    pacer.waitForOutcome("older", stale);
    const expire = vi.fn();
    pacer.begin("current", 650, expire);
    pacer.reveal("older");
    expect(stale).not.toHaveBeenCalled();
    const timedOut = vi.fn();
    pacer.waitForOutcome("current", timedOut);
    advance(35_001);
    pacer.remaining();
    expect(expire).toHaveBeenCalledTimes(1);
    expect(timedOut).toHaveBeenCalledExactlyOnceWith(true);
    const skipped = vi.fn();
    pacer.begin("skip", 650, vi.fn());
    pacer.waitForOutcome("skip", skipped);
    pacer.skip("skip");
    expect(skipped).not.toHaveBeenCalled();
    pacer.reveal("skip");
    pacer.complete("skip");
    expect(skipped).toHaveBeenCalledExactlyOnceWith(true);
    expect(pacer.remaining()).toBe(0);
  });
});
