import type { BoothLine } from "@feat/broadcast/booth/types";
import { BOOTH_CACHE } from "@feat/broadcast/offline/cacheNames";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { playGame } from "@test/helpers/broadcast";

import { makeNamedMatchup, narrate } from "../testing/transcript";
import { createVoiceEngine } from "../voice/index";
import type { VoicePack } from "../voice/pack";
import { BANTER } from "../writer/banter/index";
import { createCommentaryWriter } from "../writer/index";
import { createRecordedVoice } from "./engine";
import type { ClipLibrary, RecordedManifest } from "./library";
import { createClipLibrary, keyOf, sentencesOf } from "./library";
import type { GameRecordings } from "./oneVoice";
import { forOneGame } from "./oneVoice";

const HERE = "/broadcast/booth/";
const absolute = (url: string) => new URL(url, location.href).href;

const CALLS = [
  "Oh and one.",
  "One and two.",
  "Just misses.",
  "Foul ball.",
  "Swing and a miss, strike three!",
  "Called strike.",
  "Base hit!",
  "One out.",
  "Two down.",
];
const banter = BANTER.slice(0, 40).flatMap((exchange) => exchange.lines);

const manifest = (): RecordedManifest => {
  const clips: RecordedManifest["clips"] = { play_by_play: {}, color: {} };
  CALLS.forEach((text, i) => (clips.play_by_play[keyOf(text)] = `w${i}`));
  banter.forEach(({ speaker, text }, i) => (clips[speaker][keyOf(text)] = `b${i}`));
  clips.play_by_play["here's nash"] = "nash";
  clips.play_by_play["here's ortiz"] = "ortiz";
  return { styles: ["television"], clips, names: ["nash", "ortiz"] };
};

/** Just enough of Cache Storage. */
let saved: Map<string, Response>;
let fetched: string[];
let online: boolean;
let missing: Set<string>;
/** Files that never arrive. */
let stuck: Set<string>;

beforeEach(() => {
  saved = new Map();
  fetched = [];
  online = true;
  missing = new Set();
  stuck = new Set();
  vi.spyOn(navigator, "onLine", "get").mockImplementation(() => online);
  vi.stubGlobal("caches", {
    open: async (name: string) => {
      expect(name).toBe(BOOTH_CACHE);
      return {
        put: async (url: string, response: Response) => void saved.set(url, response),
        keys: async () => [...saved.keys()].map((url) => ({ url })),
        delete: async ({ url }: { url: string }) => saved.delete(url),
      };
    },
  });
  vi.stubGlobal("fetch", async (url: string) => {
    fetched.push(url);
    if (stuck.has(url)) return new Promise(() => undefined);
    // The list is kept by the service worker, along with whatever clips were saved.
    if (url.endsWith("manifest.json")) return new Response(JSON.stringify(manifest()));
    if (!online && !saved.has(absolute(url))) throw new TypeError("offline");
    // Unknown addresses answer with the app's own page.
    if (missing.has(url))
      return new Response("<html>", { headers: { "content-type": "text/html" } });
    return new Response(new Uint8Array(8), { headers: { "content-type": "audio/mpeg" } });
  });
  return () => {
    vi.unstubAllGlobals();
    vi.restoreAllMocks();
  };
});
afterEach(() => vi.useRealTimers());

const open = async () => {
  const library = createClipLibrary(HERE);
  await library.ready();
  return library;
};
const said = (text: string, clips: string[] | null = null): BoothLine => ({
  speaker: "play_by_play",
  text,
  energy: "calm",
  priority: 10,
  ...(clips ? { clips } : {}),
});
/** Can Walt say this? */
const says = (library: ClipLibrary, text: string) => library.find("play_by_play", text) !== null;
const never = () => new AbortController().signal;

/** A mixer channel that plays every clip in an instant. */
const speaker = () => {
  const played = vi.fn();
  const param = { value: 1, setTargetAtTime: vi.fn(), cancelScheduledValues: vi.fn() };
  const context = {
    currentTime: 0,
    decodeAudioData: async () => ({ duration: 1 }),
    createGain: () => ({ gain: param, connect: vi.fn(), disconnect: vi.fn() }),
    createBufferSource: () => {
      const source = {
        buffer: null,
        onended: null as (() => void) | null,
        connect: vi.fn(),
        stop: vi.fn(),
        start: () => {
          played();
          queueMicrotask(() => source.onended?.());
        },
      };
      return source;
    },
  };
  return { played, output: () => ({ context }) as unknown as AudioNode };
};

describe("the list of recordings", () => {
  it("finds a line whole, or puts it together sentence by sentence", async () => {
    const library = await open();
    expect(library.covers("television")).toBe(true);
    expect(library.covers("radio")).toBe(false);
    expect(library.find("play_by_play", "Just misses. One and two.")).toEqual([
      `${HERE}w2.mp3`,
      `${HERE}w1.mp3`,
    ]);
    const whole = banter.find(({ text }) => sentencesOf(text).length > 1);
    expect(whole && library.find(whole.speaker, whole.text)).toHaveLength(1);
  });

  it("has nothing for a line with one sentence that was never recorded", async () => {
    const library = await open();
    expect(library.find("play_by_play", "Just misses. Yogi Vega steps in.")).toBeNull();
    expect(library.find("color", "Just misses.")).toBeNull();
  });
});

describe("a broadcast spoken from recordings", () => {
  it("never chooses a line that was not recorded, for either announcer", async () => {
    const library = await open();
    const initial = makeNamedMatchup(4);
    const beats = narrate(playGame(4, initial).events, initial, { library });
    const lines = beats.flatMap((b) => b.lines);
    expect(lines.length).toBeGreaterThan(100);
    expect(lines.filter((l) => !l.clips?.length && !l.unrecorded)).toEqual([]);
    expect(new Set(lines.map((l) => l.speaker)).size).toBe(2);
  });

  it("still names the players where this style has no recordings", async () => {
    const library = await open();
    const initial = makeNamedMatchup(4);
    const beats = narrate(playGame(4, initial).events, initial, { library, style: "radio" });
    expect(beats.flatMap((b) => b.lines).every((l) => !l.clips)).toBe(true);
  });

  it("fetches nothing while the announcers are off, and starts when they are turned on", async () => {
    const recordings = forOneGame(createClipLibrary(HERE));
    const engine = createVoiceEngine({ output: speaker().output, recordings });
    engine.setVolume(0);
    await engine.whenReady(never());
    await engine.prepare(said("Foul ball.", [`${HERE}w3.mp3`]), never());
    expect(fetched).toEqual([]);
    engine.setVolume(0.8);
    await recordings.ready();
    expect(fetched).toEqual([`${HERE}manifest.json`]);
    engine.dispose();
  });

  it("works offline after one game, without the device's voice", async () => {
    vi.useFakeTimers();
    const recordings = forOneGame(await open());
    const { played, output } = speaker();
    const engine = createVoiceEngine({ output, recordings });
    saved.set(absolute(`${HERE}replaced.mp3`), new Response());
    const lost = `${HERE}w5.mp3`;
    missing.add(lost);
    for (let i = 0; i < 12; i++) {
      const line = said("Foul ball.", recordings.find("play_by_play", "Foul ball."));
      expect(await engine.speak(line, never())).toBe(true);
    }
    expect(played).toHaveBeenCalledTimes(12);
    expect(saved.size).toBe(1);
    await vi.advanceTimersByTimeAsync(120_000);
    const everything = [...recordings.all(), recordings.list]
      .filter((url) => url !== lost && !recordings.isName(url))
      .map(absolute);
    expect([...saved.keys()].sort()).toEqual(everything.sort());

    online = false;
    const later = await open();
    expect(later.covers("television")).toBe(true);
    expect(says(later, "Just misses. One and two.")).toBe(true);
    engine.dispose();
  });

  it("saves nothing on its own for a game that never asked for the set", async () => {
    vi.useFakeTimers();
    const recordings = await open();
    const voice = createRecordedVoice(recordings, speaker().output, { keep: false });
    for (let i = 0; i < 12; i++) {
      const line = said("Foul ball.", recordings.find("play_by_play", "Foul ball."));
      expect(await voice.speak(line, never())).toBe(true);
    }
    await vi.advanceTimersByTimeAsync(120_000);
    expect(fetched.filter((url) => url.endsWith(".mp3"))).toHaveLength(1);
    voice.dispose();
  });

  it("saves the names that were said, and no others", async () => {
    vi.useFakeTimers();
    const recordings = forOneGame(await open());
    const engine = createVoiceEngine({ output: speaker().output, recordings });
    const say = (text: string) =>
      engine.speak(said(text, recordings.find("play_by_play", text)), never());
    for (let i = 0; i < 12; i++) await say("Foul ball.");
    await vi.advanceTimersByTimeAsync(120_000);
    const common = recordings.all().length - 2;
    expect(saved.size).toBe(common + 1);
    await say("Here's Nash.");
    await vi.advanceTimersByTimeAsync(5000);
    expect(saved.has(absolute(`${HERE}nash.mp3`))).toBe(true);
    expect(saved.has(absolute(`${HERE}ortiz.mp3`))).toBe(false);
    engine.dispose();
  });

  it("does not forget a name that was said while it was saving", async () => {
    vi.useFakeTimers();
    const recordings = forOneGame(await open());
    const engine = createVoiceEngine({ output: speaker().output, recordings });
    const say = (text: string) =>
      engine.speak(said(text, recordings.find("play_by_play", text)), never());
    for (let i = 0; i < 12; i++) await say("Foul ball.");
    await vi.advanceTimersByTimeAsync(500);
    await say("Here's Nash.");
    await vi.advanceTimersByTimeAsync(120_000);
    await say("Foul ball.");
    await vi.advanceTimersByTimeAsync(5000);
    expect(saved.has(absolute(`${HERE}nash.mp3`))).toBe(true);
    engine.dispose();
  });

  it("skips a line that cannot be fetched and offers only what the device has", async () => {
    const recordings = forOneGame(await open());
    recordings
      .all()
      .filter((url) => !url.endsWith("/w0.mp3"))
      .forEach((url) => saved.set(absolute(url), new Response()));
    const engine = createVoiceEngine({ output: speaker().output, recordings });
    online = false;
    const lost = said("Oh and one.", recordings.find("play_by_play", "Oh and one."));
    expect(await engine.speak(lost, never())).toBe(false);
    await vi.waitFor(() => expect(says(recordings, "Foul ball.")).toBe(true));
    expect(says(recordings, "Oh and one.")).toBe(false);
    window.dispatchEvent(new Event("online"));
    expect(says(recordings, "Oh and one.")).toBe(true);
    engine.dispose();
  });

  it("loses one line, not the announcers, when a single file is missing", async () => {
    const recordings = forOneGame(await open());
    missing.add(`${HERE}w0.mp3`);
    const engine = createVoiceEngine({ output: speaker().output, recordings });
    const lost = said("Oh and one.", recordings.find("play_by_play", "Oh and one."));
    expect(await engine.speak(lost, never())).toBe(false);
    expect(says(recordings, "Oh and one.")).toBe(false);
    expect(says(recordings, "Foul ball.")).toBe(true);
    engine.dispose();
  });

  it("drops a call that would come too late, and never says half of one", async () => {
    vi.useFakeTimers();
    const recordings = forOneGame(await open());
    stuck.add(`${HERE}w1.mp3`);
    const { played, output } = speaker();
    const engine = createVoiceEngine({ output, recordings });
    const text = "Just misses. One and two.";
    const result = engine.speak(said(text, recordings.find("play_by_play", text)), never());
    await vi.advanceTimersByTimeAsync(1000);
    expect(await result).toBe(false);
    expect(played).not.toHaveBeenCalled();
    engine.dispose();
  });

  it("saves nothing more once the announcers are turned off, and carries on later", async () => {
    vi.useFakeTimers();
    const recordings = forOneGame(await open());
    const engine = createVoiceEngine({ output: speaker().output, recordings });
    const line = said("Foul ball.", recordings.find("play_by_play", "Foul ball."));
    for (let i = 0; i < 12; i++) await engine.speak(line, never());
    await vi.advanceTimersByTimeAsync(5000);
    engine.setVolume(0);
    await vi.advanceTimersByTimeAsync(1000);
    const before = saved.size;
    expect(before).toBeGreaterThan(5);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(saved.size).toBe(before);
    engine.setVolume(1);
    await engine.speak(line, never());
    await vi.advanceTimersByTimeAsync(120_000);
    expect(saved.size).toBe(recordings.all().length - 2 + 1);
    engine.dispose();
  });

  it("leaves the game to the other voices when hardly anything is on the device", async () => {
    online = false;
    const library = await open();
    expect(library.covers("television")).toBe(false);
  });

  it("never hands the game to another voice when the connection drops half way", async () => {
    const library = await open();
    const initial = makeNamedMatchup(4);
    const { events } = playGame(4, initial);
    const writer = createCommentaryWriter(undefined, library);
    writer.reset(initial);
    const write = (event: (typeof events)[number]) =>
      writer.write({
        beat: "result",
        event,
        presented: event.after,
        available: 6,
        style: "television",
        significance: 0,
      });
    const before = events.slice(0, 80).flatMap(write);
    expect(before.length).toBeGreaterThan(5);
    online = false;
    library
      .all()
      .slice(1, 100)
      .forEach((url) => saved.set(absolute(url), new Response()));
    await library.lost(library.all()[0], false);
    expect(library.covers("television")).toBe(false);
    const later = events.slice(80).flatMap(write);
    expect(later.length).toBeGreaterThan(5);
    expect([...before, ...later].filter(({ clips }) => !clips)).toEqual([]);
  });

  it("keeps talking in a floating window, when the page itself is hidden", async () => {
    vi.spyOn(document, "hidden", "get").mockReturnValue(true);
    const recordings = forOneGame(await open());
    const { played, output } = speaker();
    const onKindChange = vi.fn();
    const engine = createVoiceEngine({ output, recordings, onKindChange });
    document.dispatchEvent(new Event("visibilitychange"));
    const line = said("Foul ball.", recordings.find("play_by_play", "Foul ball."));
    expect(await engine.speak(line, never())).toBe(true);
    expect(played).toHaveBeenCalledOnce();
    expect(onKindChange.mock.calls).toEqual([["recorded", ""]]);
    engine.dispose();
  });

  it("does not give up a line because the connection failed once", async () => {
    const recordings = forOneGame(await open());
    stuck.add(`${HERE}w0.mp3`);
    await recordings.lost(`${HERE}w0.mp3`, false);
    expect(says(recordings, "Oh and one.")).toBe(true);
  });

  it("stays quiet, not in another voice, for a line written before the recordings came", async () => {
    const recordings = forOneGame(createClipLibrary(HERE));
    const { played, output } = speaker();
    const onKindChange = vi.fn();
    const engine = createVoiceEngine({ output, recordings, onKindChange });
    engine.setVolume(0);
    recordings.covers("television");
    engine.setVolume(1);
    expect(await engine.speak(said("Foul ball."), never())).toBe(false);
    await recordings.ready();
    expect(await engine.speak(said("Foul ball."), never())).toBe(false);
    expect(recordings.covers("television")).toBe(true);
    const line = said("Foul ball.", recordings.find("play_by_play", "Foul ball."));
    expect(await engine.speak(line, never())).toBe(true);
    expect(played).toHaveBeenCalledOnce();
    expect(onKindChange.mock.calls).toEqual([["recorded", ""]]);
    engine.dispose();
  });

  it("says that recordings will speak before the first line of a continued game", async () => {
    const recordings = forOneGame(createClipLibrary(HERE));
    const onKindChange = vi.fn();
    const engine = createVoiceEngine({ output: speaker().output, recordings, onKindChange });
    engine.setVolume(0);
    await recordings.ready();
    expect(engine.kind).not.toBe("recorded");
    engine.setVolume(1);
    await vi.waitFor(() => expect(engine.kind).toBe("recorded"));
    const line = said("Foul ball.", recordings.find("play_by_play", "Foul ball."));
    expect(await engine.speak(line, never())).toBe(true);
    expect(onKindChange.mock.calls).toEqual([["recorded", ""]]);
    engine.dispose();
  });

  /** The device has a voice of its own too. */
  const withDeviceVoice = (recordings: GameRecordings) => {
    const onKindChange = vi.fn();
    const engine = createVoiceEngine({ output: speaker().output, recordings, onKindChange });
    return { engine, onKindChange };
  };

  it("takes the promise back once another voice has to speak", async () => {
    const recordings = forOneGame(await open());
    const { engine, onKindChange } = withDeviceVoice(recordings);
    engine.setVolume(1);
    await vi.waitFor(() => expect(engine.kind).toBe("recorded"));
    recordings.settleForAnother();
    void engine.speak(said("Foul ball."), never());
    expect(engine.kind).toBe("device");
    expect(onKindChange.mock.calls).toEqual([
      ["recorded", ""],
      ["device", ""],
    ]);
    engine.dispose();
  });

  it.each(["muted", "over"])("promises nothing once the game is %s", async (how) => {
    const { engine, onKindChange } = withDeviceVoice(forOneGame(await open()));
    engine.setVolume(1);
    if (how === "muted") engine.setVolume(0);
    else engine.dispose();
    await new Promise((resolve) => setTimeout(resolve));
    expect(onKindChange).not.toHaveBeenCalled();
    if (how === "muted") engine.dispose();
  });

  it("hears of recordings that came at the second try", async () => {
    const library = createClipLibrary(HERE);
    const recordings = forOneGame(library);
    let known = false;
    recordings.covers = () => known;
    const { engine } = withDeviceVoice(recordings);
    engine.setVolume(1);
    await new Promise((resolve) => setTimeout(resolve));
    expect(engine.kind).toBe("device");
    known = true;
    await engine.whenReady(never());
    expect(engine.kind).toBe("recorded");
    engine.dispose();
  });

  it("does not promise recordings to a game that has another voice", async () => {
    const recordings = forOneGame(await open());
    recordings.settleForAnother();
    const onKindChange = vi.fn();
    const engine = createVoiceEngine({ output: speaker().output, recordings, onKindChange });
    engine.setVolume(1);
    await recordings.ready();
    await new Promise((resolve) => setTimeout(resolve));
    expect(onKindChange).not.toHaveBeenCalled();
    expect(engine.kind).not.toBe("recorded");
    engine.dispose();
  });

  it("keeps the other voice to the end of a game that began with it", async () => {
    online = false;
    const recordings = forOneGame(await open());
    const engine = createVoiceEngine({ output: speaker().output, recordings });
    expect(recordings.covers("television")).toBe(false);
    void engine.speak(said("Foul ball."), never());
    online = true;
    window.dispatchEvent(new Event("online"));
    expect(recordings.covers("television")).toBe(false);
    engine.dispose();
  });

  it("does not load the studio voices for a game that is recorded", async () => {
    const recordings = forOneGame(await open());
    const pack = { getState: () => ({ status: "ready", bytes: 1 }), files: vi.fn(() => []) };
    const engine = createVoiceEngine({
      output: speaker().output,
      recordings,
      pack: pack as unknown as VoicePack,
    });
    const line = said("Foul ball.", recordings.find("play_by_play", "Foul ball."));
    await engine.prepare(line, never());
    await engine.speak(line, never());
    expect(pack.files).not.toHaveBeenCalled();
    engine.dispose();
  });
});
