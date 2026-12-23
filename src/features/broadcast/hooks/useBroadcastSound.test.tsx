import type { Cue } from "@blipit/scene3d/timeline/types";
import type { PlayScript } from "@feat/broadcast/timeline/playScript";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { makeState } from "@test/testHelpers";

import { FakeAudioContext } from "../audio/fakeAudio.testHelper";
import type { CrowdMusic } from "../audio/types";
import { keyOf } from "../booth/recorded/library";
import { sponsorOf } from "../booth/writer/commercials";
import { COMMERCIALS } from "../booth/writer/phrases/commercials";
import { type BroadcastSettings, DEFAULT_BROADCAST_SETTINGS } from "../components/settings";
import { useBroadcastSound } from "./useBroadcastSound";

/** A break that has one. */
const before = Array.from({ length: 9 }, (_, i) =>
  makeState({ gameInstanceId: `game-${i}`, inning: 2, atBat: 0 }),
).find(sponsorOf)!;
const script = { event: { seq: 1 } } as PlayScript;
const cue: Cue = { t: 0.5, kind: "organ", piece: "stretch", maxDuration: 45 };

/** What the stands hear about the music when the organist is asked for the song. */
const listen = async (
  settings: BroadcastSettings,
  [asked, during]: [Cue, PlayScript] = [cue, script],
): Promise<(CrowdMusic | null)[]> => {
  const heard: (CrowdMusic | null)[] = [];
  const { result, unmount } = renderHook(() =>
    useBroadcastSound({
      identity: "Mesa Foxes",
      game: "a at b",
      settings,
      paused: false,
      state: makeState,
      onMusic: (music) => heard.push(music),
    }),
  );
  await act(async () => {
    window.dispatchEvent(new Event("pointerdown"));
    await vi.waitFor(() => expect(FakeAudioContext.latest).not.toBeNull());
    for (let i = 0; i < 60; i++) await Promise.resolve();
  });
  await act(async () => {
    result.current.onCue(asked, during, 0);
    for (let i = 0; i < 60; i++) await Promise.resolve();
  });
  unmount();
  return heard;
};

beforeEach(() => {
  FakeAudioContext.latest = null;
  vi.stubGlobal("AudioContext", FakeAudioContext);
  vi.stubGlobal("fetch", (url: string) =>
    Promise.resolve({
      ok: true,
      arrayBuffer: () => Promise.resolve({ name: /([^/]+)\.\w+$/.exec(url)?.[1] }),
      json: () => Promise.resolve({}),
    }),
  );
});
afterEach(() => vi.unstubAllGlobals());

it("tells the stands when the song starts and when it is cut short", async () => {
  const [song, stop, ...rest] = await listen(DEFAULT_BROADCAST_SETTINGS);
  expect(song).toMatchObject({ sung: true });
  expect(song!.startsIn).toBeGreaterThan(1);
  expect(stop).toBeNull();
  expect(rest).toEqual([]);
});

it("tells them nothing with the sound off, so they keep their own time", async () => {
  const settings = { ...DEFAULT_BROADCAST_SETTINGS };
  const muted = { ...settings, volumes: { ...settings.volumes, music: 0 } };
  expect(await listen(muted)).toEqual([]);
});

/** Songs and themes, by name, that were played. */
const played = () =>
  FakeAudioContext.latest!.nodes.flatMap(({ buffer, startedAt }) =>
    startedAt !== null && /^(walkup|tv)_/.test(buffer?.name ?? "") ? [buffer!.name] : [],
  );

it.each([
  ["tv", ["tv_break"]],
  ["radio", ["tv_break"]],
  ["seat", []],
  ["eyes", []],
] as const)("opens a break for somebody watching by %s with %j", async (watching, expected) => {
  const halfInning: Cue = { t: 0.4, kind: "organ", piece: "half_inning", maxDuration: 18 };
  await listen({ ...DEFAULT_BROADCAST_SETTINGS, watching }, [halfInning, script]);
  expect(played()).toEqual(expected);
});

it.each([
  ["a home hitter who walks up", 1, "matchup", 1],
  ["a home hitter who is already up", 1, "between_pitches", 0],
  ["a visitor", 0, "matchup", 0],
] as const)("plays for %s", async (_, atBat, beat, songs) => {
  const atBatCue: Cue = { t: 0.6, kind: "organ", piece: "at_bat", maxDuration: 18 };
  const during = {
    event: { seq: 1, before: makeState({ atBat, batterIndex: [2, 4] }) },
    cues: [{ t: 0.4, kind: "booth", beat }],
  } as unknown as PlayScript;
  await listen(DEFAULT_BROADCAST_SETTINGS, [atBatCue, during]);
  expect(played()).toHaveLength(songs);
});

describe("the commercial in a break", () => {
  const LINES = ["read", "asks", "answer"];
  const heardBy = async (settings: BroadcastSettings) => {
    vi.stubGlobal("fetch", (url: string) => {
      const [said, asks, answer] = COMMERCIALS[sponsorOf(before)!];
      const clips = {
        play_by_play: { [keyOf(said)]: "read", [keyOf(answer)]: "answer" },
        color: { [keyOf(asks)]: "asks" },
      };
      return Promise.resolve({
        ok: true,
        arrayBuffer: () => Promise.resolve({ name: /([^/]+)\.\w+$/.exec(url)?.[1] }),
        json: () => Promise.resolve({ styles: ["television", "radio"], clips }),
      });
    });
    const cues: Cue[] = [
      { t: 5, kind: "booth", beat: "half_break" },
      { t: 60, kind: "booth", beat: "windup" },
    ];
    const during = { event: { seq: 1, before }, cues } as unknown as PlayScript;
    await listen(settings, [cues[0], during]);
    return FakeAudioContext.latest!.nodes.flatMap(({ buffer, startedAt }) =>
      startedAt !== null && LINES.includes(buffer?.name ?? "") ? [buffer!.name] : [],
    );
  };
  const inTheSeat: BroadcastSettings = {
    ...DEFAULT_BROADCAST_SETTINGS,
    watching: "seat",
    muted: { ...DEFAULT_BROADCAST_SETTINGS.muted, booth: true },
  };

  it("comes from the loudspeakers for somebody in the stands without announcers", async () => {
    expect(await heardBy(inTheSeat)).toEqual(LINES);
  });

  it("does not when there are announcers to read it, on TV, or in a fast game", async () => {
    expect(await heardBy({ ...inTheSeat, muted: DEFAULT_BROADCAST_SETTINGS.muted })).toEqual([]);
    expect(await heardBy({ ...inTheSeat, watching: "tv" })).toEqual([]);
    expect(await heardBy({ ...inTheSeat, pacing: "fast" })).toEqual([]);
  });
});
