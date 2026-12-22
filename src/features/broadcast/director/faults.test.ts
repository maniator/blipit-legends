import type { PlayEvent } from "@feat/gameplay/context/index";
import { appLog } from "@shared/utils/logger";
import { afterEach, beforeAll, expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { Director } from "./Director";

vi.setConfig({ testTimeout: 300_000, hookTimeout: 300_000 });

/** Plays that cannot be built, by sequence number. */
const broken = vi.hoisted(() => new Set<number>());
vi.mock("@feat/broadcast/timeline/buildScript", async (original) => {
  const real = await original<typeof import("@feat/broadcast/timeline/buildScript")>();
  const buildPlayScript: typeof real.buildPlayScript = (event, options) => {
    if (broken.has(event.seq)) throw new Error("no such pose");
    return real.buildPlayScript(event, options);
  };
  return { ...real, buildPlayScript };
});

let events: PlayEvent[];
beforeAll(() => {
  events = playGame(42).events.slice(0, 12);
});
afterEach(() => {
  broken.clear();
  vi.restoreAllMocks();
});

const watch = (director: Director): number[] => {
  const revealed: number[] = [];
  let next = 0;
  for (let step = 0; step < 20_000; step++) {
    const { settled, revealedSeq } = director.snapshot();
    if (revealedSeq > (revealed.at(-1) ?? 0)) revealed.push(revealedSeq);
    if (settled && next === events.length) break;
    if (settled) director.enqueue([events[next++]]);
    director.advance(0.25);
  }
  expect(director.snapshot().settled).toBe(true);
  return revealed;
};

it("goes on past a play that cannot be shown", () => {
  const log = vi.spyOn(appLog, "error").mockImplementation(() => {});
  [events[1], events[4], events[5]].forEach(({ seq }) => broken.add(seq));
  expect(watch(new Director("fast"))).toEqual(events.map(({ seq }) => seq));
  expect(log).toHaveBeenCalled();
});

it("offers no replay of the play before one that cannot be shown", () => {
  vi.spyOn(appLog, "error").mockImplementation(() => {});
  const [first, second] = events.filter(({ kind }) => kind === "pitch");
  broken.add(second.seq);
  const director = new Director("fast");
  director.enqueue([first]);
  while (!director.snapshot().settled) director.advance(0.25);
  expect(director.snapshot().canReplay).toBe(true);
  director.enqueue([second]);
  expect(director.snapshot()).toMatchObject({ canReplay: false, revealedSeq: second.seq });
});

it("settles several waiting plays when none of them can be shown", () => {
  vi.spyOn(appLog, "error").mockImplementation(() => {});
  events.forEach(({ seq }) => broken.add(seq));
  const director = new Director("fast");
  director.enqueue(events.slice(0, 5));
  expect(director.snapshot()).toMatchObject({ settled: true, revealedSeq: events[4].seq });
});

it("goes on when not even the players in their places can be shown", () => {
  vi.spyOn(appLog, "error").mockImplementation(() => {});
  const director = new Director("fast");
  director.enqueue(events.slice(0, 4));
  events.slice(1, 3).forEach(({ seq }) => broken.add(seq));
  for (let step = 0; step < 2_000; step++) director.advance(0.25);
  expect(director.snapshot()).toMatchObject({ settled: true, revealedSeq: events[3].seq });
});

it("goes on when the sound or the crowd fails", () => {
  vi.spyOn(appLog, "error").mockImplementation(() => {});
  const fail = () => {
    throw new Error("audio is gone");
  };
  const director = new Director("fast", { onScript: fail, onCue: fail, onFlush: fail });
  expect(watch(director)).toEqual(events.map(({ seq }) => seq));
  expect(() => director.setPacing("instant")).not.toThrow();
});
