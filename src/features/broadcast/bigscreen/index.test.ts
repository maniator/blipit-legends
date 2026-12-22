import { describe, expect, it } from "vitest";

import { drawShow, showFor, type ShowFrame } from "./index";

/** Records every call, and refuses what a real canvas would refuse or silently drop. */
const recorder = (): { g: CanvasRenderingContext2D; calls: string[]; depth: () => number } => {
  const calls: string[] = [];
  let depth = 0;
  const g = new Proxy({} as Record<string, unknown>, {
    set: (_, name, value) => {
      if (/NaN|undefined|Infinity/.test(String(value)))
        throw new Error(`bad ${String(name)}: ${String(value)}`);
      calls.push(`${String(name)}=${String(value)}`);
      return true;
    },
    get:
      (_, name) =>
      (...args: unknown[]) => {
        for (const arg of args)
          if (typeof arg === "number" && !Number.isFinite(arg))
            throw new Error(`${String(name)}(${args.join()})`);
        if (name === "ellipse" && ((args[2] as number) < 0 || (args[3] as number) < 0))
          throw new Error(`negative radius: ${args.join()}`);
        if (name === "save") depth++;
        if (name === "restore") depth--;
        calls.push(`${String(name)}(${args.join()})`);
        if (name === "measureText") return { width: String(args[0]).length * 40 };
        if (name === "createLinearGradient") return { addColorStop: () => undefined };
        return undefined;
      },
  });
  return { g: g as unknown as CanvasRenderingContext2D, calls, depth: () => depth };
};

const seedFor = (kind: "derby" | "caps"): string => {
  let i = 0;
  while (showFor(`game-${i}`) !== kind) i++;
  return `game-${i}`;
};

const frame = (over: Partial<ShowFrame>): ShowFrame => ({
  width: 1024,
  height: 432,
  time: 0,
  duration: 12,
  seed: "game",
  park: "Harbor Light Park",
  home: "Tides",
  colors: ["#12305e", "#f2542d"],
  ...over,
});

const callsFor = (over: Partial<ShowFrame>): string[] => {
  const { g, calls } = recorder();
  drawShow(g, frame(over));
  return calls;
};

const shows = (calls: string[], text: string): boolean =>
  calls.some((call) => call.startsWith("fillText(") && call.includes(text));

describe("the big screen", () => {
  it("runs the derby about two times in three", () => {
    const seeds = Array.from({ length: 3000 }, (_, i) => `game-${i}`);
    const share = seeds.filter((seed) => showFor(seed) === "derby").length / seeds.length;
    expect(share).toBeGreaterThan(0.62);
    expect(share).toBeLessThan(0.71);
  });

  it.each(["derby", "caps"] as const)("draws %s cleanly at any length and time", (kind) => {
    const seed = seedFor(kind);
    for (const duration of [4, 5.5, 8.9, 9, 13, 30, 60])
      for (const [width, height] of [
        [1024, 432],
        [1024, 576],
        [300, 400],
      ] as const)
        for (let part = -0.1; part <= 1.3; part += 0.035) {
          const { g, depth, calls } = recorder();
          drawShow(g, frame({ seed, duration, width, height, time: part * duration }));
          expect(depth()).toBe(0);
          expect(calls.length).toBeGreaterThan(50);
        }
  });

  it.each(["derby", "caps"] as const)("ends %s in time and holds the last picture", (kind) => {
    const seed = seedFor(kind);
    for (const duration of [4, 7, 20, 60]) {
      const last = callsFor({ seed, duration, time: duration });
      expect(shows(last, kind === "derby" ? "WINS!" : "IT WAS NUMBER")).toBe(true);
      expect(callsFor({ seed, duration, time: duration + 100 })).toEqual(last);
    }
  });

  it("draws the same moment the same way in any order", () => {
    const { g, calls } = recorder();
    const seed = seedFor("derby");
    for (const time of [9, 2, 5]) drawShow(g, frame({ seed, time }));
    expect(calls.slice(-callsFor({ seed, time: 5 }).length)).toEqual(callsFor({ seed, time: 5 }));
  });

  it("copes with a missing name, odd colors and an empty canvas", () => {
    for (const time of [0, 5, 12])
      for (const kind of ["derby", "caps"] as const)
        expect(() =>
          callsFor({ seed: seedFor(kind), time, home: "", park: "", colors: ["#fff", "teal"] }),
        ).not.toThrow();
    expect(callsFor({ width: 0 })).toEqual([]);
  });
});
