import type { BoothConductor } from "@feat/broadcast/booth";
import type { BoothLine } from "@feat/broadcast/booth/types";
import { commercialLines, sponsorOf } from "@feat/broadcast/booth/writer/commercials";
import { DEFAULT_BROADCAST_SETTINGS } from "@feat/broadcast/components/settings";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { act, renderHook } from "@testing-library/react";
import { describe, expect, it } from "vitest";

import { makeState } from "@test/testHelpers";

import { commercialReader, useCommercialLine } from "./useCommercialLine";

/** The bottom of the first or the top of the second, whichever has the commercial. */
const before = [
  makeState({ gameInstanceId: "g", inning: 1, atBat: 1 }),
  makeState({ gameInstanceId: "g", inning: 2, atBat: 0 }),
].find(sponsorOf)!;
const script = {
  event: { seq: 7, before },
  cues: [{ t: 5, kind: "booth", beat: "half_break" }],
} as unknown as PlayScript;
const lines = commercialLines(sponsorOf(before)!) as BoothLine[];
const booth = (planned: boolean) => ({ expects: () => planned }) as unknown as BoothConductor;

describe("useCommercialLine", () => {
  it("follows the announcers from before the first line to the last", () => {
    const { result } = renderHook(useCommercialLine);
    const line = () => result.current.lineFor(before, "booth");
    // The half has turned, and the play with the break is still to come.
    expect(line()).toBeNull();
    act(() => result.current.onBreak(script, "booth", booth(true)));
    expect(line()).toBeNull();
    const seen = lines.map((said) => {
      act(() => result.current.onSaid(said));
      return line();
    });
    expect(seen).toEqual([0, 1, 2]);
    act(() => result.current.onSaid(null));
    act(() => result.current.onOver());
    expect(line()).toBe(2);
  });

  it("follows the loudspeakers by number", () => {
    const { result } = renderHook(useCommercialLine);
    act(() => result.current.onBreak(script, "loudspeakers", null));
    act(() => result.current.onNumber(1));
    expect(result.current.lineFor(before, "loudspeakers")).toBe(1);
  });

  it("leaves the screen to its own time when nobody reads it after all", () => {
    const { result } = renderHook(useCommercialLine);
    const line = () => result.current.lineFor(before, "booth");
    expect(result.current.lineFor(before, null)).toBeUndefined();
    act(() => result.current.onBreak(script, "booth", booth(false)));
    expect(line()).toBeUndefined();
    act(() => result.current.onBreak(script, "loudspeakers", null));
    act(() => result.current.onNumber(null));
    expect(line()).toBeUndefined();
    act(() => result.current.onBreak(script, "booth", booth(true)));
    act(() => result.current.onOver());
    expect(line()).toBeUndefined();
  });

  it("tells the screen when a read is cut off, but leaves a finished joke up", () => {
    const { result } = renderHook(useCommercialLine);
    const line = (reader: "booth" | "loudspeakers" | null = "booth") =>
      result.current.lineFor(before, reader);
    act(() => result.current.onBreak(script, "booth", booth(true)));
    act(() => result.current.onSaid(lines[0]!));
    // The booth is muted, or the viewer takes a seat.
    expect(line(null)).toBeUndefined();
    expect(line("loudspeakers")).toBeUndefined();
    expect(line()).toBe(0);
    act(() => result.current.onCut());
    expect(line()).toBeUndefined();
    act(() => result.current.onBreak(script, "booth", booth(true)));
    act(() => result.current.onSaid(lines[2]!));
    act(() => result.current.onCut());
    expect(line()).toBe(2);
    expect(line(null)).toBe(2);
  });

  it("has nothing to say about a half without a commercial", () => {
    const { result } = renderHook(useCommercialLine);
    const stretch = makeState({ gameInstanceId: "g", inning: 7, atBat: 1 });
    expect(result.current.lineFor(stretch, "booth")).toBeUndefined();
  });
});

it("knows who reads the commercials", () => {
  const tv = DEFAULT_BROADCAST_SETTINGS;
  const quiet = { ...tv, muted: { ...tv.muted, booth: true } };
  expect(commercialReader(tv)).toBe("booth");
  expect(commercialReader({ ...tv, pacing: "fast" })).toBeNull();
  expect(commercialReader(quiet)).toBeNull();
  expect(commercialReader({ ...quiet, watching: "seat" })).toBe("loudspeakers");
});
