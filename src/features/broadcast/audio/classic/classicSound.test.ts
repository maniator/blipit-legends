import { FakeAudioContext } from "@feat/broadcast/audio/fakeAudio.testHelper";
import type { PitchEvent } from "@feat/gameplay/context/playEvents";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import type { ClassicSound } from "./classicSound";
import { CLASSIC_CLIPS, createClassicSound } from "./classicSound";

const PACE = { speed: 700, managedTeam: null } as const;
const { events } = playGame(3);
const pitch = (wanted: (event: PitchEvent) => boolean) =>
  events.find((event): event is PitchEvent => event.kind === "pitch" && wanted(event))!;
const stretch = pitch(({ before, endsHalf }) => endsHalf && before.inning === 7 && !before.atBat);
const single = pitch(({ result }) => result === "single");
const halfEnd = pitch(({ before, endsHalf }) => endsHalf && before.inning === 2);

const settle = async () => {
  for (let i = 0; i < 30; i++) await Promise.resolve();
};

describe("stadium sound in Classic", () => {
  let sound: ClassicSound;
  const fetched: string[] = [];
  const context = () => FakeAudioContext.latest!;

  beforeEach(() => {
    vi.useFakeTimers();
    fetched.length = 0;
    FakeAudioContext.latest = null;
    vi.stubGlobal("AudioContext", FakeAudioContext);
    vi.stubGlobal("fetch", (url: string) => {
      const name = /([^/]+)\.mp3$/.exec(url)![1];
      fetched.push(name);
      return Promise.resolve({ ok: true, arrayBuffer: () => Promise.resolve({ name }) });
    });
    sound = createClassicSound({ identity: "Mesa Foxes", game: "a" });
  });
  afterEach(() => {
    sound.dispose();
    vi.useRealTimers();
    vi.unstubAllGlobals();
  });
  const start = async (crowd: number, music: number) => {
    sound.setVolumes({ crowd, music });
    sound.unlock();
    await settle();
  };

  it("downloads nothing for the organ alone, and only its own recordings for the crowd", async () => {
    await start(0, 1);
    sound.play(stretch, PACE);
    expect(context().keysBetween(0, 20)).toBeGreaterThan(5);
    expect(fetched).toEqual([]);
    sound.setVolumes({ crowd: 0.6, music: 1 });
    await settle();
    expect([...fetched].sort()).toEqual([...CLASSIC_CLIPS].sort());
    expect(context().sounding().sort()).toEqual(["bed_high", "bed_low"]);
  });

  it("cheers with whatever recordings Classic has", async () => {
    await start(1, 0);
    for (let i = 0; i < 4; i++) {
      sound.play(single, PACE);
      expect(context().sounding().some((name) => /^(cheer|roar|applause)_/.test(name))).toBe(true); // prettier-ignore
      context().advance(20);
    }
    expect(context().keysBetween(0, 99)).toBe(0);
  });

  it("lets the stretch play out, and stops it when the manager is asked something", async () => {
    await start(0, 1);
    sound.play(stretch, PACE);
    context().advance(1);
    const planned = context().keysBetween(1, 6);
    sound.play(halfEnd, PACE);
    expect(context().keysBetween(1, 6)).toBe(planned);
    sound.hush();
    const left = context().keysBetween(0, 99);
    context().advance(12);
    expect(context().keysBetween(0, 99)).toBe(left);
    sound.play(halfEnd, PACE);
    const now = context().currentTime;
    expect(context().keysBetween(now, now + 5)).toBeGreaterThan(0);
  });
});
