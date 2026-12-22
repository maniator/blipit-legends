import { describe, expect, it } from "vitest";

import type { ClipLibrary } from "../clips";
import type { Sounding } from "../sounding";
import { createStadiumLife } from "./life";

const MINUTES = 30;

/** Everything one evening in the stands plays, with when. */
const evening = (seed: string, excitement: number) => {
  const heard: { name: string; when: number }[] = [];
  const node = { connect: () => undefined, disconnect: () => undefined, pan: { value: 0 } };
  const ctx = {
    currentTime: 0,
    createBufferSource: () => ({}) as { buffer?: { name: string } },
    createStereoPanner: () => node,
    createConstantSource: () => ({ start: () => undefined, stop: () => undefined }),
  };
  const sounding = {
    start: ({ buffer }: { buffer: { name: string } }, { when }: { when: number }) =>
      heard.push({ name: buffer.name, when }),
  };
  const life = createStadiumLife({
    ctx: ctx as unknown as BaseAudioContext,
    clips: { get: (name: string) => ({ name }) } as unknown as ClipLibrary,
    output: node as unknown as AudioNode,
    seed,
    sounding: sounding as unknown as Sounding,
    chunkSeconds: MINUTES * 60,
  });
  life.setExcitement(excitement);
  life.setRunning(true);
  return heard;
};
const voices = (heard: ReturnType<typeof evening>) =>
  heard.filter(({ name }) => /^(fan|vendor)_/.test(name));

describe("life in the stands", () => {
  it.each([0, 0.5, 1])("never repeats a fan or vendor within four minutes (excitement %s)", (e) => {
    ["Harbor Kites", "Mesa Foxes", "Dune Owls"].forEach((seed) => {
      const last = new Map<string, number>();
      voices(evening(seed, e)).forEach(({ name, when }) => {
        expect(when - (last.get(name) ?? -Infinity)).toBeGreaterThanOrEqual(240);
        last.set(name, when);
      });
      expect(last.size).toBe(12);
    });
  });

  it("spreads the voices out instead of going silent after a busy start", () => {
    const times = voices(evening("Harbor Kites", 0.4)).map(({ when }) => when);
    const gaps = times.slice(1).map((when, i) => when - times[i]);
    expect(Math.min(...gaps)).toBeGreaterThan(10);
    expect(Math.max(...gaps)).toBeLessThan(75);
  });
});
