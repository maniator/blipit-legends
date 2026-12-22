import { describe, expect, it } from "vitest";

import { advance, createGame } from "../steps";
import { playGame, testSetup } from "../testing";
import { keepUp, openSaved, SAVE_FORMAT, saveGame, startRunning, workloads } from "./index";

const size = (value: unknown): number => JSON.stringify(value).length / 1024;

describe("a saved game", () => {
  it("stays within its size limits, at every pitch of long games too", () => {
    let [most, snapshot] = [0, 0];
    for (const seed of [1, 7, 60]) {
      let running = startRunning(createGame(testSetup(seed, { spread: 20, tracks: true })));
      while (running.game.phase.at !== "final") {
        running = keepUp(running, advance(running.game, { until: "pitch" }));
        const saved = saveGame(running);
        most = Math.max(most, size(saved));
        snapshot = Math.max(snapshot, size(saved.snapshot));
        for (const half of running.closed) expect(size(half)).toBeLessThan(100);
      }
      expect(size(running.book)).toBeLessThan(40);
    }
    expect(most).toBeLessThan(80);
    expect(snapshot).toBeLessThan(25);
  });

  it("says why it can't be opened, and never throws", () => {
    const { game } = advance(createGame(testSetup(1)), { until: "pitch" });
    const fresh = startRunning(createGame(testSetup(1)));
    const good = saveGame(keepUp(fresh, advance(fresh.game, { until: "pitch" })));
    expect(openSaved(good)).toMatchObject({ ok: true });
    expect(openSaved({ ...good, format: SAVE_FORMAT + 1 })).toEqual({ ok: false, why: "newer" });
    expect(openSaved(saveGame(playGame(testSetup(1))))).toEqual({ ok: false, why: "finished" });
    // A book that missed some events doesn't belong to this game.
    const torn = saveGame({ ...fresh, game });
    for (const bad of [null, "text", [], {}, { ...good, setup: null }, torn])
      expect(openSaved(bad)).toEqual({ ok: false, why: "damaged" });
  });

  it("skips events it has already written down, and won't miss any", () => {
    const fresh = startRunning(createGame(testSetup(2)));
    const first = advance(fresh.game, { until: "half" });
    const once = keepUp(fresh, first);
    expect(keepUp(once, first).book).toEqual(once.book);
    const second = advance(first.game, { until: "half" });
    expect(() => keepUp(fresh, second)).toThrow("missing");
  });

  it("lists every pitcher who appeared, with pitches thrown", () => {
    const { book } = playGame(testSetup(3));
    const list = workloads(book);
    expect(list.filter((one) => one.started)).toHaveLength(2);
    expect(list).toHaveLength(book.teams[0].mound.length + book.teams[1].mound.length);
    expect(list.every((one) => one.pitches >= 0)).toBe(true);
    expect(list.reduce((sum, one) => sum + one.outs, 0)).toBeGreaterThanOrEqual(51);
  });
});
