import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import { track } from "../../analytics/events";
import type { GameRecordings } from "../recorded/oneVoice";
import type { BoothLine, VoiceEngine } from "../types";
import { pickDeviceVoices, registerFor } from "./deviceEngine";
import { createVoiceEngine } from "./index";
import { deliveryFor, finish, SAMPLE_RATE, styleFor, tokenize } from "./kokoro";
import { createNeuralEngine, splitForSpeech } from "./neuralEngine";
import type { VoicePack } from "./pack";
import { createPausableTimers } from "./pausable";
import { phonemize, toKokoroSymbols } from "./phonemes";
import type { FromWorker, ToWorker } from "./protocol";
import { createSynthPool } from "./synthPool";

vi.mock("../../analytics/events", () => ({ track: vi.fn() }));

const line = (text: string, priority = 10): BoothLine => ({
  speaker: "play_by_play",
  text,
  energy: "calm",
  priority,
});
const flushPromises = async () => {
  for (let i = 0; i < 10; i++) await Promise.resolve();
};
const never = () => new AbortController().signal;

const readyPack = {
  getState: () => ({ status: "ready", bytes: 1 }),
  files: () => ["ort.mjs"],
  read: async () => new Blob(["x"]),
} as unknown as VoicePack;

class FakeWorker {
  onmessage: ((e: { data: FromWorker }) => void) | null = null;
  onerror: (() => void) | null = null;
  sent: ToWorker[] = [];
  terminated = false;
  postMessage(message: ToWorker) {
    this.sent.push(message);
  }
  terminate() {
    this.terminated = true;
  }
  reply(data: FromWorker) {
    this.onmessage?.({ data });
  }
  get jobs() {
    return this.sent.flatMap((m) => (m.type === "speak" ? [m.job.text] : []));
  }
}

const setUpPool = async (workers = 1) => {
  const made: FakeWorker[] = [];
  const onFailure = vi.fn();
  const pool = createSynthPool({
    pack: readyPack,
    onFailure,
    plan: { workers, threads: 1 },
    createWorker: () => {
      made.push(new FakeWorker());
      return made[made.length - 1] as unknown as Worker;
    },
  });
  await flushPromises();
  return { pool, made, onFailure };
};
const clip = (): FromWorker => ({ type: "clip", samples: new Float32Array(10).fill(0.1) });

describe("phonemes", () => {
  it("translates eSpeak symbols to the alphabet Kokoro was trained on", () => {
    expect(toKokoroSymbols("ɡˈeɪm dʒˈʌdʒ tʃˈeɪs hˈoʊm")).toBe("ɡˈAm ʤˈʌʤ ʧˈAs hˈOm");
  });

  it("keeps punctuation and uses pinned names, including custom ones", async () => {
    const raw = vi.fn(async (text: string) => `<${text}>`);
    const result = await phonemize("Yogi Vega, safe! Zork waits.", raw, { Zork: "zˈɔɹk" });
    expect(result).toBe("jˈOɡi vˈAɡə, <safe>! zˈɔɹk <waits>.");
    expect(raw.mock.calls.flat()).toEqual(["safe", "waits"]);
  });
});

describe("kokoro helpers", () => {
  it("pads tokens and ignores symbols the model does not know", () => {
    expect(tokenize("sA §f")).toEqual([0, 61, 24, 16, 48, 0]);
    expect(tokenize("a".repeat(900)).length).toBeLessThanOrEqual(510);
  });

  it("gives each announcer their own style, livelier as the moment grows", () => {
    const bank = (v: number) => new Float32Array(510 * 256).fill(v);
    const voices = { am_fenrir: bank(1), am_michael: bank(0), am_eric: bank(5) };
    expect(styleFor(voices, "color", "calm", 20)[0]).toBe(5);
    const calm = styleFor(voices, "play_by_play", "calm", 20)[0];
    expect(styleFor(voices, "play_by_play", "electric", 20)[0]).toBeGreaterThan(calm);
    expect(deliveryFor("electric").speed).toBeGreaterThan(deliveryFor("calm").speed);
  });

  it("trims silence, evens out loudness and never clips", () => {
    const samples = new Float32Array(SAMPLE_RATE);
    for (let i = 6000; i < 12000; i++) samples[i] = Math.sin(i / 8) * 0.02;
    samples[8000] = 0.9;
    const out = finish(samples, "electric");
    expect(out.length).toBeLessThan(10000);
    expect(Math.max(...out.map(Math.abs))).toBeLessThanOrEqual(0.9);
    expect(finish(new Float32Array(100), "calm").every((s) => s === 0)).toBe(true);
  });
});

describe("splitForSpeech", () => {
  it("leaves calls whole and splits long remarks at sentences", () => {
    expect(splitForSpeech("Strike three! Two down.")).toHaveLength(1);
    const long =
      "Hello, everybody, and welcome to the ballpark. The Foxes against the Kites. I'm Walt.";
    const parts = splitForSpeech(long);
    expect(parts.length).toBeGreaterThan(1);
    expect(parts.join(" ")).toBe(long);
    expect(Math.min(...parts.map((p) => p.length))).toBeGreaterThanOrEqual(24);
  });
});

describe("synth pool", () => {
  it("works through the queue one job per worker and reuses clips", async () => {
    const { pool, made } = await setUpPool();
    const [worker] = made;
    const a = pool.request(line("A."), never());
    const b = pool.request(line("B."), never());
    expect(worker.jobs).toEqual([]);
    worker.reply({ type: "ready" });
    expect(worker.jobs).toEqual(["A."]);
    worker.reply(clip());
    expect(await a).toHaveLength(10);
    expect(worker.jobs).toEqual(["A.", "B."]);
    worker.reply(clip());
    await b;
    expect(await pool.request(line("A."), never())).toHaveLength(10);
    expect(worker.jobs).toHaveLength(2);
  });

  it("drops queued lines nobody wants any more", async () => {
    const { pool, made } = await setUpPool();
    const stale = new AbortController();
    const dropped = pool.request(line("Old."), stale.signal);
    void pool.request(line("New."), never());
    stale.abort();
    expect(await dropped).toBeNull();
    made[0].reply({ type: "ready" });
    expect(made[0].jobs).toEqual(["New."]);
  });

  it("adds the second worker only once the first runs, and survives losing it", async () => {
    const { pool, made, onFailure } = await setUpPool(2);
    expect(made).toHaveLength(1);
    made[0].reply({ type: "ready" });
    expect(made).toHaveLength(2);
    made[1].reply({ type: "failed", message: "out of memory" });
    expect(onFailure).not.toHaveBeenCalled();
    void pool.request(line("Still here."), never());
    expect(made[0].jobs).toEqual(["Still here."]);
    made[0].onerror?.();
    expect(onFailure).toHaveBeenCalledTimes(1);
  });
});

describe("neural engine on a slow device", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("stays quiet for late lines, then reports the device once", async () => {
    const worker = new FakeWorker();
    const onUnusable = vi.fn();
    const engine = createNeuralEngine({
      pack: readyPack,
      onUnusable,
      output: () => ({}) as AudioNode,
      plan: { workers: 1, threads: 1 },
      createWorker: () => worker as unknown as Worker,
    });
    await flushPromises();
    worker.reply({ type: "ready" });
    for (let i = 0; i < 8; i++) {
      const spoken = engine.speak(line(`Line ${i}.`), never());
      await vi.advanceTimersByTimeAsync(10000);
      await spoken;
    }
    expect(onUnusable).toHaveBeenCalledTimes(1);
    engine.dispose();
    expect(worker.terminated).toBe(true);
  });
});

describe("neural engine before sound is allowed", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("is ready only with a running model and an unlocked mixer, and admits it was not heard", async () => {
    const worker = new FakeWorker();
    let mixer: AudioNode | null = null;
    const engine = createNeuralEngine({
      pack: readyPack,
      onUnusable: vi.fn(),
      output: () => mixer,
      plan: { workers: 1, threads: 1 },
      createWorker: () => worker as unknown as Worker,
    });
    const ready = vi.fn();
    void engine.whenReady(never()).then(ready);
    await flushPromises();
    const spoken = engine.speak(line("Welcome."), never());
    worker.reply({ type: "ready" });
    await vi.advanceTimersByTimeAsync(5000);
    expect(await spoken).toBe(false);
    expect(ready).not.toHaveBeenCalled();
    mixer = {} as AudioNode;
    await vi.advanceTimersByTimeAsync(200);
    expect(ready).toHaveBeenCalled();
    engine.dispose();
  });
});

describe("voice engine selection", () => {
  it("falls back when the pack is not downloaded, and respects silence", () => {
    const pack = { getState: () => ({ status: "available", bytes: 1 }) } as unknown as VoicePack;
    expect(createVoiceEngine({ output: () => null, pack }).kind).not.toBe("neural");
    expect(createVoiceEngine({ output: () => null, prefer: "silent" }).kind).toBe("silent");
  });
});

/** The recordings of a game whose list has come, without the line anybody asks for. */
const recordings: GameRecordings = {
  covers: () => true,
  find: () => null,
  all: () => [],
  isName: () => false,
  list: "",
  ready: () => Promise.resolve(),
  lost: () => Promise.resolve(),
  due: () => true,
  settleForAnother: () => undefined,
  settled: () => false,
};

describe("studio voices on trial", () => {
  let worker: FakeWorker;
  const seconds = (length: number) => new Float32Array(SAMPLE_RATE * length);
  const onKindChange = vi.fn();
  let count = 0;
  /** Makes two-second clips, each taking the next of `madeInMs`. */
  const feed = async (engine: VoiceEngine, ...madeInMs: number[]) => {
    for (const ms of madeInMs) {
      void engine.prepare(line(`Line ${count++}.`), never());
      await vi.advanceTimersByTimeAsync(ms);
      worker.reply({ type: "clip", samples: seconds(2) });
      await flushPromises();
    }
  };
  const trial = async (...madeInMs: number[]) => {
    const engine = createVoiceEngine({ output: () => null, pack: readyPack, onKindChange });
    await flushPromises();
    worker.reply({ type: "ready" });
    await feed(engine, ...madeInMs);
    return engine;
  };

  beforeEach(() => {
    vi.useFakeTimers();
    onKindChange.mockReset();
    localStorage.clear();
    worker = new FakeWorker();
    vi.stubGlobal("Worker", function StubWorker() {
      return worker;
    });
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    localStorage.clear();
  });

  it("begins on the device's voice and moves to the studio when the device keeps up", async () => {
    const early = createVoiceEngine({ output: () => null, pack: readyPack });
    expect(early.kind).toBe("device");
    early.dispose();
    worker = new FakeWorker();
    const engine = await trial(...Array<number>(5).fill(500));
    expect(engine.kind).toBe("neural");
    expect(onKindChange.mock.calls).toEqual([["neural", ""]]);
  });

  it("still counts on the recordings when the studio voices fail before anybody spoke", async () => {
    const output = () => null;
    const engine = createVoiceEngine({ output, pack: readyPack, recordings, onKindChange });
    void engine.prepare(line("Written before the recordings came."), never());
    engine.setVolume(1);
    await flushPromises();
    worker.onerror?.();
    await flushPromises();
    expect(engine.kind).toBe("recorded");
    expect(onKindChange.mock.calls.length).toBeGreaterThan(1);
    expect(onKindChange.mock.lastCall?.[0]).toBe("recorded");
    expect(track).toHaveBeenLastCalledWith("broadcast_voices_failed", { reason: "broken" });
    engine.dispose();
  });

  it("says a play the recordings never learned with another voice, and nothing else", async () => {
    const said: string[] = [];
    const before = window.speechSynthesis;
    window.speechSynthesis = {
      getVoices: () => [{ name: "Google US English", lang: "en-US" }],
      speak: (utterance: SpeechSynthesisUtterance) => {
        said.push(utterance.text);
        utterance.onstart?.({} as SpeechSynthesisEvent);
        utterance.onend?.({} as SpeechSynthesisEvent);
      },
      cancel: () => undefined,
      pause: () => undefined,
      resume: () => undefined,
    } as unknown as SpeechSynthesis;
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        constructor(public text: string) {}
      },
    );
    const engine = createVoiceEngine({ output: () => null, recordings, onKindChange });
    engine.setVolume(1);
    await vi.advanceTimersByTimeAsync(10);
    expect(engine.kind).toBe("recorded");
    expect(await engine.speak(line("Ball two."), never())).toBe(false);
    const spoken = engine.speak({ ...line("Out at home!"), unrecorded: true }, never());
    await vi.advanceTimersByTimeAsync(5000);
    expect(await spoken).toBe(true);
    expect(said).toEqual(["Out at home!"]);
    // The settings still name the voice of the game.
    expect(engine.kind).toBe("recorded");
    engine.dispose();
    window.speechSynthesis = before;
  });

  it("gives a phone that is busy loading the stadium the time to catch up", async () => {
    const loading = Array<number>(8).fill(4000);
    expect((await trial(...loading)).kind).toBe("device");
    expect(onKindChange).not.toHaveBeenCalled();
    worker = new FakeWorker();
    const engine = await trial(...loading, 1300, 1300, 1300, 1300);
    expect(engine.kind).toBe("neural");
  });

  it("changes voice between plays when it is told when those are", async () => {
    let next: () => void = () => undefined;
    const engine = createVoiceEngine({
      output: () => null,
      pack: readyPack,
      betweenPlays: (takeOver) => (next = takeOver),
    });
    await flushPromises();
    worker.reply({ type: "ready" });
    await feed(engine, ...Array<number>(5).fill(500));
    expect(engine.kind).toBe("device");
    next();
    expect(engine.kind).toBe("neural");
  });

  it("does not hold the time behind another app against the device", async () => {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    const engine = createVoiceEngine({ output: () => null, pack: readyPack });
    await flushPromises();
    worker.reply({ type: "ready" });
    await feed(engine, 500, 500, 500);
    void engine.prepare(line("Away."), never());
    for (const away of [true, false]) {
      hidden.mockReturnValue(away);
      document.dispatchEvent(new Event("visibilitychange"));
      await vi.advanceTimersByTimeAsync(60_000);
    }
    hidden.mockReturnValue(true);
    document.dispatchEvent(new Event("visibilitychange"));
    hidden.mockReturnValue(false);
    document.dispatchEvent(new Event("visibilitychange"));
    worker.reply({ type: "clip", samples: seconds(2) });
    await flushPromises();
    await feed(engine, 500, 500);
    expect(engine.kind).toBe("neural");
    hidden.mockRestore();
  });

  it("tries again next game when the device was only slow at first", async () => {
    const engine = await trial(...Array<number>(12).fill(6000), ...Array<number>(13).fill(1700));
    expect(engine.kind).toBe("device");
    expect(onKindChange).toHaveBeenCalledExactlyOnceWith("device", expect.stringContaining("slow"));
    worker = new FakeWorker();
    createVoiceEngine({ output: () => null, pack: readyPack });
    await flushPromises();
    expect(worker.sent).toHaveLength(1);
  });

  it("stays on the device's voice when it cannot, and does not try again next game", async () => {
    const engine = await trial(...Array<number>(25).fill(6000));
    expect(engine.kind).toBe("device");
    expect(worker.terminated).toBe(true);
    expect(onKindChange).toHaveBeenCalledExactlyOnceWith("device", expect.stringContaining("slow"));
    expect(track).toHaveBeenLastCalledWith("broadcast_voices_failed", { reason: "slow" });

    worker = new FakeWorker();
    const next = createVoiceEngine({ output: () => null, pack: readyPack });
    await flushPromises();
    expect(next.kind).toBe("device");
    expect(worker.sent).toEqual([]);
  });

  it("never makes a line wait for the voice being tested", async () => {
    const engine = createVoiceEngine({ output: () => null, pack: readyPack });
    const prepared = vi.fn();
    void engine.prepare(line("Welcome."), never()).then(prepared);
    await flushPromises();
    expect(prepared).toHaveBeenCalled();
    engine.dispose();
  });
});

describe("device voices", () => {
  const voice = (name: string, lang = "en-US") => ({ name, lang }) as SpeechSynthesisVoice;

  it("prefers two different American men", () => {
    const picked = pickDeviceVoices([
      voice("Daniel", "en-GB"),
      voice("Microsoft Zira"),
      voice("Microsoft David"),
      voice("Microsoft Guy Online (Natural)"),
      voice("Thomas", "fr-FR"),
    ]);
    expect(picked.play_by_play?.name).toContain("Guy");
    expect(picked.color?.name).toContain("David");
  });

  it("never bends the device's voice to make a man of it", () => {
    const pitchOf = (...installed: SpeechSynthesisVoice[]) => {
      const picked = pickDeviceVoices(installed);
      return { walt: registerFor("play_by_play", picked), jim: registerFor("color", picked) };
    };
    // Android does not say whether a voice is a man's, and usually lends a woman's.
    expect(pitchOf(voice("English United States"), voice("English United States 2"))).toEqual({
      walt: 1,
      jim: 1,
    });
    expect(pitchOf().walt).toBe(1);
    // Two people even when there is only one voice.
    expect(pitchOf(voice("Google US English"))).toEqual({ walt: 1, jim: 1.1 });
    expect(pitchOf(voice("Microsoft David"))).toEqual({ walt: 1, jim: 1.15 });
  });

  it("prefers a man with another accent to a voice that may be a woman's", () => {
    const man = voice("Google UK English Male", "en-GB");
    const picked = pickDeviceVoices([voice("Google US English"), man]);
    expect(picked.play_by_play).toBe(man);
    expect(picked.color).toBe(man);
  });

  it.each([
    [
      "an iPhone",
      ["Fred/en-US", "Samantha/en-US", "Daniel/en-GB", "Karen/en-AU"],
      "Daniel",
      "Daniel",
    ],
    ["British Windows", ["Microsoft Hazel/en-GB", "Microsoft George/en-GB"], "George", "George"],
    [
      "Edge",
      ["Microsoft AvaMultilingual Online (Natural)/en-US", "Microsoft AndrewMultilingual/en-US"],
      "Andrew",
      "Andrew",
    ],
    ["a Mac's joke voices", ["Albert/en-US", "Samantha/en-US", "Daniel/en-GB"], "Daniel", "Daniel"],
    ["Google's codes", ["Google en-us-x-iol/en-US", "Google en-us-x-sfg/en-US"], "iol", "iol"],
  ])("finds two men, or one with two pitches, on %s", (_device, installed, walt, jim) => {
    const picked = pickDeviceVoices(
      installed.map((entry) => voice(...(entry.split("/") as [string, string]))),
    );
    expect(picked.play_by_play?.name).toContain(walt);
    expect(picked.color?.name).toContain(jim);
  });

  it("never gives Jim a voice known to be a woman's", () => {
    const [plain, woman] = [voice("English One"), voice("Samantha")];
    expect(pickDeviceVoices([plain, woman]).color).toBe(plain);
    const other = voice("English Two");
    expect(pickDeviceVoices([plain, woman, other]).color).toBe(other);
  });

  it("copes with one voice or none", () => {
    const only = voice("Default");
    expect(pickDeviceVoices([only])).toEqual({ play_by_play: only, color: only });
    expect(pickDeviceVoices([])).toEqual({ play_by_play: null, color: null });
  });
});

describe("pausable timers", () => {
  beforeEach(() => void vi.useFakeTimers());
  afterEach(() => void vi.useRealTimers());

  it("does not count time while paused", async () => {
    const timers = createPausableTimers();
    const done = vi.fn();
    void timers.wait(1000, never()).then(done);
    await vi.advanceTimersByTimeAsync(600);
    timers.setPaused(true);
    await vi.advanceTimersByTimeAsync(5000);
    expect(done).not.toHaveBeenCalled();
    timers.setPaused(false);
    await vi.advanceTimersByTimeAsync(399);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2);
    expect(done).toHaveBeenCalled();
  });
});
