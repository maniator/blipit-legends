import { describe, expect, it } from "vitest";

import type { Answer, Order } from "../contract";
import { advance, createGame, ENGINE_VERSION } from "../steps";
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
        for (const half of running.closed) expect(size(half.events)).toBeLessThan(100);
      }
      expect(size(running.book)).toBeLessThan(40);
    }
    expect(most).toBeLessThan(100);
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
    const hollow = { format: 1, setup: {}, snapshot: {}, book: {}, current: [] };
    const { now } = good.snapshot!;
    const noTeams = { ...good, snapshot: { ...good.snapshot, now: { ...now, teams: undefined } } };
    const old = { ...good, format: 0 };
    for (const bad of [null, "text", [], {}, { ...good, setup: null }, torn, hollow, noTeams, old])
      expect(openSaved(bad)).toEqual({ ok: false, why: "damaged" });
  });

  it("remembers the version that began it, and those that played it on", () => {
    const good = saveGame(startRunning(createGame(testSetup(1))));
    const old = { ...good, snapshot: { ...good.snapshot!, engine: "0" } };
    const opened = openSaved(old);
    if (!opened.ok) throw new Error(opened.why);
    expect(opened.running.game).toMatchObject({ engine: "0", continuedBy: [ENGINE_VERSION] });
    const again = openSaved(saveGame(opened.running));
    expect(again.ok && again.running.game.continuedBy).toEqual([ENGINE_VERSION]);
  });

  it("from before pitchers had their own pitches lists them for a person who has to choose one", () => {
    const setup = testSetup(1);
    const id = setup.teams[1].startingPitcher;
    const orders: Order[] = [{ do: "takeSeat", seat: { side: 1, role: "player", id } }];
    const fresh = startRunning(createGame(setup));
    const asked = keepUp(fresh, advance(fresh.game, { orders, until: "pitch" }));
    const now = saveGame(asked);
    const context = { batter: setup.teams[0].lineup[0]!.id };
    const ifSilent = { kind: "fastball", target: { x: 0, y: 0 } };
    const open = { ...now.snapshot!.open!, context, ifSilent };
    const opened = openSaved({ ...now, format: 1, snapshot: { ...now.snapshot, open } });
    if (!opened.ok) throw new Error(opened.why);
    expect(opened.running.game.open).toEqual(asked.game.open);
    const answer: Answer = { question: open.id, by: "skip" };
    expect(advance(opened.running.game, { answer, until: "pitch" }).events.length).toBeGreaterThan(
      1,
    );
  });

  it("with a defensive shift on, or asked about, goes on without it", () => {
    const orders: Order[] = [{ do: "takeSeat", seat: { side: 1, role: "manager" } }];
    const fresh = startRunning(createGame(testSetup(1)));
    const saved = saveGame(keepUp(fresh, advance(fresh.game, { orders, until: "phase" })));
    const { now, ...rest } = saved.snapshot!;
    const shifted = now.teams.map((team) => ({
      ...{ ...team, shift: true },
      settings: { ...team.settings, shift: true },
    }));
    const question = {
      ...{ id: "q9", kind: "shift", seat: { side: 1, role: "manager" }, ifSilent: "normal" },
      context: { batter: saved.setup.teams[0].lineup[0]!.id },
    };
    const snapshot = {
      ...{ ...rest, engine: "3", open: question, waiting: [{ do: "shift", on: true }] },
      now: { ...now, teams: shifted, asked: [...now.asked, "half:shift"] },
    };
    const opened = openSaved(JSON.parse(JSON.stringify({ ...saved, snapshot })));
    if (!opened.ok) throw new Error(opened.why);
    const { game } = opened.running;
    expect(game.open).toBeNull();
    expect(game.now).toEqual(now);
    expect(JSON.stringify(game)).not.toMatch(/shift/);
    const left: Order[] = [{ do: "leaveSeat", seat: { side: 1, role: "manager" } }];
    expect(advance(game, { orders: left, until: "final" }).game.phase.at).toBe("final");
  });

  it("in the middle of a play says from which tick the picture goes on", () => {
    let running = startRunning(createGame(testSetup(1, { tracks: true })));
    const tick = () => (running.game.phase.at === "live" ? running.game.phase.play.tick : 0);
    while (tick() < 103) running = keepUp(running, advance(running.game, { until: "tick" }));
    const opened = openSaved(JSON.parse(JSON.stringify(saveGame(running))));
    if (!opened.ok) throw new Error(opened.why);
    const { events } = advance(opened.running.game, { until: "pitch" });
    const play = events.find((e) => e.type === "playOver");
    expect(play?.type === "playOver" && play.track?.from).toBe(105);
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
    expect(list.every((one) => one.pitches > 0)).toBe(true);
    expect(list.reduce((sum, one) => sum + one.outs, 0)).toBeGreaterThanOrEqual(51);
  });
});
