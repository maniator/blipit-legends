import type { Cue, PlayScript } from "@feat/broadcast/timeline/types";
import { act, renderHook } from "@testing-library/react";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { makeState } from "@test/testHelpers";

import { FakeAudioContext } from "../audio/fakeAudio.testHelper";
import type { CrowdMusic } from "../audio/types";
import { type BroadcastSettings, DEFAULT_BROADCAST_SETTINGS } from "../components/settings";
import { useBroadcastSound } from "./useBroadcastSound";

const script = { event: { seq: 1 } } as PlayScript;
const cue: Cue = { t: 0.5, kind: "organ", piece: "stretch", maxDuration: 45 };

/** What the stands hear about the music when the organist is asked for the song. */
const listen = async (settings: BroadcastSettings): Promise<(CrowdMusic | null)[]> => {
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
  act(() => result.current.onCue(cue, script, 0));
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
