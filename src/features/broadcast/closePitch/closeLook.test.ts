import type { PitchEvent, PlayEvent } from "@feat/gameplay/context/playEvents";
import { beforeAll, describe, expect, it, vi } from "vitest";

import { playNewEngineGame } from "@test/helpers/newEngineBroadcast";

import { closeLookOf, edgeOf } from "./closeLook";

vi.setConfig({ hookTimeout: 300_000 });

const isPitch = (event: PlayEvent): event is PitchEvent => event.kind === "pitch";

let pitches: PitchEvent[];
let called: PitchEvent;
beforeAll(async () => {
  pitches = (await Promise.all([3, 4].map(playNewEngineGame))).flat().filter(isPitch);
  called = pitches.find(({ recorded, result }) => recorded?.call === "calledStrike" && !result)!;
});

/** The same pitch somewhere else, `n` times over so that chance evens out. */
const thrownAt = (
  x: number,
  y: number,
  change: Partial<PitchEvent> = {},
  call: NonNullable<PitchEvent["recorded"]>["call"] = "calledStrike",
  n = 200,
) =>
  Array.from({ length: n }, (_, i) => {
    const recorded = called.recorded!;
    const flight = { ...recorded.flight, spot: { x, y } };
    return closeLookOf({
      ...called,
      ...change,
      seq: 1000 + i,
      recorded: { ...recorded, call, flight },
    } as PitchEvent);
  });

describe("what the announcers find close", () => {
  it("is some of a game's pitches, and a replay for fewer still", () => {
    const looks = pitches.map(closeLookOf).filter((look) => look !== null);
    const replays = looks.filter(({ level }) => level === "breakdown");
    // Two games.
    expect(looks.length).toBeGreaterThan(40);
    expect(looks.length).toBeLessThan(pitches.length / 4);
    expect(replays.length).toBeGreaterThan(12);
    expect(replays.length).toBeLessThan(50);
  });

  it("is nothing down the middle and nothing far outside", () => {
    expect(thrownAt(0, 0).every((look) => look === null)).toBe(true);
    expect(thrownAt(1.7, 0, {}, "ball").every((look) => look === null)).toBe(true);
  });

  it("is a pitch at the edge, about which they may each be wrong", () => {
    const looks = thrownAt(1.03, 0).filter((look) => look !== null);
    expect(looks.length).toBeGreaterThan(150);
    for (const look of looks) expect(look).toMatchObject({ about: "call", truth: "ball" });
    for (const who of ["walt", "josie"] as const)
      expect(new Set(looks.map((look) => look[who]))).toEqual(
        new Set(["strike", "ball", "unsure"]),
      );
    expect(looks.some(({ walt, josie }) => walt === "strike" && josie === "ball")).toBe(true);
  });

  it("always gets a replay when it ended the at-bat", () => {
    for (const look of thrownAt(1.02, 0.4, { result: "strikeout" }))
      if (look) expect(look.level).toBe("breakdown");
    const usual = thrownAt(1.02, 0.4).filter((look) => look?.level === "breakdown");
    expect(usual.length).toBeLessThan(100);
  });

  it("is a swing at strike three only when it was well off the plate", () => {
    const swung = { swing: true } as never;
    const recorded = { ...called.recorded!, swing: swung };
    const strikeThree = { recorded, result: "strikeout" } as Partial<PitchEvent>;
    const at = (x: number) => {
      const flight = { ...recorded.flight, spot: { x, y: 0 } };
      const event = { ...called, ...strikeThree, seq: 5000 + x * 100 } as PitchEvent;
      return closeLookOf({ ...event, recorded: { ...recorded, call: "swingingStrike", flight } });
    };
    expect(at(1.8)).toMatchObject({ about: "chase", level: "breakdown", truth: "ball" });
    expect(at(1.2)).toBeNull();
    expect(at(0.5)).toBeNull();
  });

  it("leaves alone what cannot be judged: the older engine, the last out, intentional walks", () => {
    const close = { ...called, seq: 1, recorded: undefined };
    expect(closeLookOf(close)).toBeNull();
    expect(thrownAt(1.01, 0, { endsGame: true }).every((look) => look === null)).toBe(true);
    const free = { outcome: "intentional_walk" } as Partial<PitchEvent>;
    expect(thrownAt(1.01, 0, free, "ball").every((look) => look === null)).toBe(true);
  });

  it("is the same for the same game", () => {
    for (const event of pitches) expect(closeLookOf({ ...event })).toEqual(closeLookOf(event));
  });
});

it("names the side for the hitter who is up", () => {
  expect(edgeOf({ x: 1, y: 0 }, "L")).toBe("inside");
  expect(edgeOf({ x: 1, y: 0 }, "R")).toBe("outside");
  expect(edgeOf({ x: -1, y: 0 }, "R")).toBe("inside");
  expect(edgeOf({ x: 0.2, y: 1 }, "R")).toBe("high");
  expect(edgeOf({ x: 0.2, y: -1 }, "R")).toBe("low");
});
