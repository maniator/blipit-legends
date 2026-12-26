import type { BoothBeat, Cue } from "@blipit/scene3d/timeline/types";
import { act, renderHook } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";

import { makeState } from "@test/testHelpers";

import type { StadiumAudio } from "../audio/types";
import type { BoothConductor, BoothConductorOptions } from "../booth/conductor";
import type { BoothLine } from "../booth/types";
import { commercialLines, sponsorOf } from "../booth/writer/commercials";
import { type BroadcastSettings, DEFAULT_BROADCAST_SETTINGS } from "../components/settings";
import type { PlayScript } from "../timeline/playScript";
import { useBroadcastSound } from "./useBroadcastSound";

/** The announcers and the park's loudspeakers, as they tell the hook what they say. */
const voices = vi.hoisted(() => ({
  announce: (_: unknown) => {},
  readInPark: null as ((line: number | null) => void) | null,
}));
vi.mock("../booth/index", async (importOriginal) => ({
  ...(await importOriginal<object>()),
  createBoothConductor: ({ onLine }: BoothConductorOptions): Partial<BoothConductor> => {
    voices.announce = onLine as (line: unknown) => void;
    return {
      ...{ plan: vi.fn(), cue: vi.fn(), flush: vi.fn(), setPaused: vi.fn(), dispose: vi.fn() },
      expects: () => true,
    };
  },
}));
vi.mock("../audio/index", () => ({
  createStadiumAudio: () =>
    new Proxy({} as Record<string, unknown>, {
      get: (_, name) => {
        if (name === "onMusic") return () => () => undefined;
        if (name !== "playCommercial") return () => undefined;
        return (...[, { onLine }]: Parameters<StadiumAudio["playCommercial"]>) => {
          voices.readInPark = onLine ?? null;
        };
      },
    }),
}));

/** A half with a commercial before it, and the play that has its break. */
const before = Array.from({ length: 9 }, (_, i) =>
  makeState({ gameInstanceId: `game-${i}`, inning: 2, atBat: 0 }),
).find(sponsorOf)!;
const at = (beat: BoothBeat, t: number): Cue => ({ t, kind: "booth", beat });
const cues = [at("half_break", 5), at("windup", 60)];
const script = {
  ...{ cues, duration: 70, revealAt: 62, significance: 0 },
  event: { kind: "pitch", seq: 1, before, after: before },
} as unknown as PlayScript;
const [read, asks, answer] = commercialLines(sponsorOf(before)!) as BoothLine[];

const TV = DEFAULT_BROADCAST_SETTINGS;
const IN_THE_SEAT: BroadcastSettings = {
  ...TV,
  watching: "seat",
  muted: { ...TV.muted, booth: true },
};
const follow = (settings: BroadcastSettings) => {
  const { result } = renderHook(() =>
    useBroadcastSound({
      ...{ identity: "Mesa Foxes", game: "a at b", settings, paused: false },
      ...{ state: makeState, onMusic: () => {} },
    }),
  );
  act(() => result.current.onScript(script));
  const line = () => result.current.commercialLine(before);
  const after = (work: () => void) => {
    act(work);
    return line();
  };
  return {
    line,
    after,
    cue: (cue: Cue) => after(() => result.current.onCue(cue, script, 0)),
    flush: () => after(() => result.current.onFlush()),
  };
};

beforeEach(() => {
  voices.readInPark = null;
});

it("tells the big screen each line that the announcers begin", () => {
  const { line, after, cue } = follow(TV);
  expect(line()).toBeNull();
  cue(cues[0]);
  const said = [read, asks, answer].map((next) => after(() => voices.announce(next)));
  expect(said).toEqual([0, 1, 2]);
  expect(voices.readInPark).toBeNull();
});

it("tells it each line that the loudspeakers begin, for somebody in the stands", () => {
  const { line, after, cue } = follow(IN_THE_SEAT);
  expect(line()).toBeNull();
  cue(cues[0]);
  const said = [0, 1, 2].map((next) => after(() => voices.readInPark!(next)));
  expect(said).toEqual([0, 1, 2]);
});

it("no longer waits for a voice once the pitcher comes set", () => {
  const { line, cue } = follow(TV);
  cue(cues[0]);
  expect(line()).toBeNull();
  expect(cue(cues[1])).toBeUndefined();
});

it("takes the picture down when the viewer skips ahead in the middle", () => {
  const { after, cue, flush } = follow(TV);
  cue(cues[0]);
  expect(after(() => voices.announce(read))).toBe(0);
  expect(flush()).toBeUndefined();
});
