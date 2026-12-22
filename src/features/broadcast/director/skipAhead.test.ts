import type { PlayEvent, State } from "@feat/gameplay/context/index";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";
import { makeState } from "@test/helpers/gameplay";

import { Director } from "./Director";
import { couldEndGame, isBigMomentNext, isTense } from "./moment";

vi.setConfig({ testTimeout: 60_000, hookTimeout: 60_000 });

const SEEDS = Array.from({ length: 40 }, (_, i) => 500 + i);
let games: PlayEvent[][];
beforeAll(() => {
  games = SEEDS.map((seed) => playGame(seed).events);
});

/**
 * Watches a game the way the page runs it: the next play comes once the last has settled. Each
 * stop is watched for `watched` plays before skipping again.
 */
const skipThrough = (events: PlayEvent[], watched = 1) => {
  const revealed: number[] = [];
  const stops: PlayEvent[] = [];
  const scripts: PlayEvent[] = [];
  const director = new Director("fast", { onScript: ({ event }) => scripts.push(event) });
  director.subscribe(() => {
    const { revealedSeq } = director.snapshot();
    if (revealedSeq && revealed[revealed.length - 1] !== revealedSeq) revealed.push(revealedSeq);
  });
  let next = 0;
  let left = 0;
  for (let step = 0; step < 100_000; step++) {
    const { settled, skipping } = director.snapshot();
    if (settled && next === events.length) return { revealed, stops, scripts, director };
    if (settled && !skipping && left-- <= 0) {
      director.skipAhead();
      left = 0;
    }
    if (director.snapshot().settled) {
      const wasSkipping = director.snapshot().skipping;
      director.enqueue([events[next++]]);
      if (wasSkipping && !director.snapshot().skipping) {
        stops.push(events[next - 1]);
        left = watched;
      }
    }
    director.advance(0.5);
  }
  throw new Error("the game never finished");
};

describe("the next big moment", () => {
  const situation = (state: Partial<State>) => makeState({ ...state });

  it("can end on a last out, a double play or one swing, and only from the ninth on", () => {
    const ninth = { inning: 9, atBat: 0, score: [1, 9] } as const;
    const top = (patch: Partial<State>) => situation({ ...ninth, score: [1, 9], ...patch });
    expect(couldEndGame(top({ outs: 1 }))).toBe(false);
    expect(couldEndGame(top({ outs: 2 }))).toBe(true);
    expect(couldEndGame(top({ outs: 1, baseLayout: [1, 0, 0] }))).toBe(true);
    expect(couldEndGame(top({ outs: 2, inning: 8 }))).toBe(false);
    expect(couldEndGame(top({ outs: 2, score: [9, 1] }))).toBe(false);
    const bottom = { atBat: 1 as const, score: [4, 2] as [number, number], outs: 0 };
    expect(couldEndGame(top({ ...bottom, baseLayout: [1, 0, 0] }))).toBe(false);
    expect(couldEndGame(top({ ...bottom, baseLayout: [1, 1, 0] }))).toBe(true);
  });

  it("is tense late and close or with a rally on, not in a rout", () => {
    expect(isTense(situation({ inning: 1 }))).toBe(false);
    expect(isTense(situation({ inning: 9, score: [3, 3], baseLayout: [0, 1, 0] }))).toBe(true);
    expect(isTense(situation({ inning: 8, score: [12, 1], baseLayout: [1, 1, 1] }))).toBe(false);
  });

  it("never lets a game end without having stopped for it", () => {
    for (const events of games) {
      const last = events[events.length - 1];
      expect(couldEndGame(last.before)).toBe(true);
      expect(events.some(isBigMomentNext)).toBe(true);
    }
  });

  it("stops a handful of times in a typical game", () => {
    const stops = games.map((events) => events.filter(isBigMomentNext).length);
    const median = stops.sort((a, b) => a - b)[SEEDS.length / 2];
    expect(median).toBeGreaterThanOrEqual(2);
    expect(median).toBeLessThanOrEqual(8);
  });

  it("is chosen without knowing what follows", () => {
    // The same situation gets the same answer however the play that led there is told.
    for (const event of games[0]) {
      if (event.kind !== "pitch") continue;
      const retold = { ...event, endsGame: !event.endsGame, runs: 99 };
      expect(isBigMomentNext(retold)).toBe(isBigMomentNext(event));
    }
  });
});

describe("skipping ahead", () => {
  it("gets through complete games with every outcome made public once, in order", () => {
    for (const events of games.slice(0, 12)) {
      const { revealed, stops, scripts, director } = skipThrough(events);
      expect(revealed).toEqual(events.map(({ seq }) => seq));
      expect(director.snapshot()).toMatchObject({ settled: true, skipping: false });
      expect(stops.length).toBeGreaterThan(0);
      // What follows each stop is acted out, on a field that shows the situation.
      for (const stop of stops) {
        if (stop.after.gameOver) continue;
        expect(scripts.map(({ seq }) => seq)).toContain(stop.seq + 1);
      }
    }
  });

  const quiet = () => {
    const events = games[0];
    const director = new Director("realistic");
    director.enqueue([events[0]]);
    return { events, director };
  };

  it("cuts the play on screen short and passes over the next ones silently", () => {
    const { events } = quiet();
    const onCue = vi.fn();
    const onFlush = vi.fn();
    const director = new Director("realistic", { onCue, onFlush });
    director.enqueue([events[0]]);
    director.skipAhead();
    expect(onFlush).toHaveBeenCalled();
    onCue.mockClear();
    director.enqueue([events[1]]);
    expect(director.snapshot()).toMatchObject({
      skipping: true,
      settled: true,
      revealedSeq: events[1].seq,
      canReplay: false,
    });
    expect(onCue).not.toHaveBeenCalled();
  });

  it("puts everyone where the game now is when it stops", () => {
    const events = games[0];
    const stop = events.findIndex(isBigMomentNext);
    const director = new Director("realistic");
    director.skipAhead();
    for (const event of events.slice(0, stop + 1)) director.enqueue([event]);
    const { after, seq } = events[stop];
    expect(director.snapshot()).toMatchObject({ skipping: false, settled: true, momentSeq: seq });
    expect(director.frame()!.script.event).toMatchObject({ kind: "session", before: after });
    // Asking again leaves this moment and looks for the next one.
    director.skipAhead();
    expect(director.snapshot()).toMatchObject({ skipping: true, momentSeq: null });
  });

  it("shows plays that were already waiting behind the moment", () => {
    const events = games[0];
    const stop = events.findIndex(isBigMomentNext);
    const director = new Director("realistic");
    director.skipAhead();
    director.enqueue(events.slice(0, stop + 2));
    expect(director.snapshot()).toMatchObject({ skipping: false, revealedSeq: events[stop].seq });
    expect(director.frame()!.script.event).toBe(events[stop + 1]);
  });

  it("gives the field back on request, on pause and for another game", () => {
    for (const interrupt of [
      (d: Director) => d.stopSkipping(),
      (d: Director) => d.setPaused(true),
    ]) {
      const { events, director } = quiet();
      director.skipAhead();
      director.enqueue([events[1]]);
      interrupt(director);
      expect(director.snapshot()).toMatchObject({ skipping: false, momentSeq: null });
      expect(director.frame()!.script.event.before).toBe(events[1].after);
    }
    const { events, director } = quiet();
    director.skipAhead();
    director.enqueue([{ ...events[1], kind: "session" } as PlayEvent]);
    expect(director.snapshot()).toMatchObject({ skipping: false, revealed: null });
  });

  it("does nothing after the final out", () => {
    const events = games[0];
    const director = new Director("realistic");
    director.enqueue(events.slice(-1));
    director.skip();
    director.skipAhead();
    expect(director.snapshot().skipping).toBe(false);
  });
});
