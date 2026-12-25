import { beforeAll, describe, expect, it, vi } from "vitest";

import { SPONSORS } from "../timeline/commercials";
import { drawCommercial, RECORDED } from ".";
import { recorder } from "./recorder.testHelper";

/** Waiting for a voice: nobody has asked yet. */
const UNASKED = { asks: Infinity, answers: Infinity, punch: Infinity };

const callsAt = (
  sponsor: (typeof SPONSORS)[number],
  time: number,
  beats = RECORDED[sponsor],
): string[] => {
  const { g, calls, depth } = recorder();
  drawCommercial(g, sponsor, { width: 1024, height: 576, time, beats });
  expect(depth()).toBe(0);
  return calls;
};
const textsAt = (...args: Parameters<typeof callsAt>): string[] =>
  callsAt(...args)
    .filter((call) => call.startsWith("fillText("))
    .map((call) => call.slice(9).split(",")[0]!);

/** What each one must say, and what gives its joke away before the answer. */
const TOLD = {
  whistlestop: { name: "WHISTLESTOP HOT DOGS", joke: "LOOK AT YOU." },
  brightwater: { name: "BRIGHTWATER PLUMBING", joke: "AT A TIME." },
  kestrel: { name: "KESTREL AIR", joke: "DIDN'T SAY" },
  verticopolis: { name: "VERTICO", joke: "HEY!" },
  gumlark: { name: null, joke: "IN ONE." },
  your_ad_here: { name: "YOUR AD HERE: hello@gumlark.com", joke: "JUST US." },
} as const;

describe("the joke commercials", () => {
  beforeAll(() => {
    vi.stubGlobal("Path2D", class {});
    return () => vi.unstubAllGlobals();
  });

  it.each(SPONSORS)("draws every moment of %s, read aloud or not", (sponsor) => {
    for (let time = 0; time < 14; time += 0.1) {
      expect(callsAt(sponsor, time).length).toBeGreaterThan(10);
      expect(callsAt(sponsor, time, UNASKED).length).toBeGreaterThan(10);
    }
  });

  it.each(SPONSORS)("names %s from start to finish", (sponsor) => {
    const { name } = TOLD[sponsor];
    if (name)
      for (const time of [0.5, 2.8, 4, 5, 9]) expect(textsAt(sponsor, time)).toContain(name);
    // The studio's name is a drawing, not text.
    else
      expect(callsAt(sponsor, 1).filter((call) => call.startsWith("fill(")).length).toBeGreaterThan(
        3,
      );
  });

  it.each(SPONSORS)("keeps the joke of %s until the answer", (sponsor) => {
    const { joke } = TOLD[sponsor];
    for (let time = 0; time < RECORDED[sponsor].answers; time += 0.1)
      expect(textsAt(sponsor, time)).not.toContain(joke);
    for (let time = 0; time < 14; time += 0.5)
      expect(textsAt(sponsor, time, { ...UNASKED, asks: 3 })).not.toContain(joke);
    expect(textsAt(sponsor, RECORDED[sponsor].punch + 1)).toContain(joke);
  });

  it("draws nothing on a screen without a size", () => {
    const { g, calls } = recorder();
    drawCommercial(g, "kestrel", { width: 0, height: 0, time: 1, beats: RECORDED.kestrel });
    expect(calls).toEqual([]);
  });
});
