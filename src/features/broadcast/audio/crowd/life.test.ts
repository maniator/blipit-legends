import { describe, expect, it } from "vitest";

import type { ClipLibrary } from "../clips";
import type { Sounding } from "../sounding";
import { createStadiumLife } from "./life";

const MINUTES = 30;

/** Everything one evening in the stands plays, with when. */
const evening = (seed: string, excitement: number, skipEvery = 0) => {
  const heard: { name: string; when: number }[] = [];
  const node = { connect: () => undefined, disconnect: () => undefined, pan: { value: 0 } };
  const ctx = {
    currentTime: 0,
    createBufferSource: () => ({ playbackRate: { value: 1 } }) as { buffer?: { name: string } },
    createStereoPanner: () => node,
    createConstantSource: () => ({ start: () => undefined, stop: () => undefined }),
  };
  const sounding = {
    flush: () => undefined,
    start: ({ buffer }: { buffer: { name: string } }, { when }: { when: number }) =>
      heard.push({ name: buffer.name, when }),
  };
  const life = createStadiumLife({
    ctx: ctx as unknown as BaseAudioContext,
    clips: { get: (name: string) => ({ name }) } as unknown as ClipLibrary,
    output: node as unknown as AudioNode,
    seed,
    sounding: sounding as unknown as Sounding,
    chunkSeconds: skipEvery ? 12 : MINUTES * 60,
  });
  life.setExcitement(excitement);
  life.setRunning(true);
  // Turning the crowd off and on again plans anew, as a skip does.
  for (let now = skipEvery; skipEvery && now < MINUTES * 60; now += skipEvery) {
    ctx.currentTime = now;
    life.setRunning(false);
    heard.splice(0, heard.length, ...heard.filter(({ when }) => when <= now));
    life.setRunning(true);
  }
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

  it.each([0.1, 0.4, 0.8])("is never quiet for long, and rests its whistles (%s)", (excitement) => {
    ["Harbor Kites", "Mesa Foxes", "Dune Owls", "Lakeview Larks"].forEach((seed) => {
      const heard = evening(seed, excitement);
      const gaps = heard.slice(1).map(({ when }, i) => when - heard[i].when);
      expect(Math.max(...gaps)).toBeLessThan(20);
      const last = new Map<string, number>();
      heard.forEach(({ name, when }) => {
        expect(when - (last.get(name) ?? -Infinity)).toBeGreaterThanOrEqual(40);
        last.set(name, when);
      });
    });
  });

  it.each([5, 15])("still rests and spreads its voices when skipping every %s seconds", (every) => {
    const heard = voices(evening("Harbor Kites", 0.4, every));
    const gaps = heard.slice(1).map(({ when }, i) => when - heard[i].when);
    expect(heard.length).toBeGreaterThan(MINUTES / 2);
    expect(Math.min(...gaps)).toBeGreaterThan(10);
    const last = new Map<string, number>();
    heard.forEach(({ name, when }) => {
      expect(when - (last.get(name) ?? -Infinity)).toBeGreaterThanOrEqual(240);
      last.set(name, when);
    });
  });
});
