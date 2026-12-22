import type { BoothLine } from "@feat/broadcast/booth/types";

import { createDeviceEngine } from "./deviceEngine";

const line = (text: string): BoothLine => ({
  speaker: "play_by_play",
  text,
  energy: "calm",
  priority: 10,
});
const never = () => new AbortController().signal;

/** Behaves as Chrome does: a paused queue never moves, and `resume` is ignored with no line in it. */
class ChromeSpeech {
  queue: SpeechSynthesisUtterance[] = [];
  said: string[] = [];
  stuck = false;
  getVoices = () => [{ name: "Google US English", lang: "en-US" }] as SpeechSynthesisVoice[];
  speak(utterance: SpeechSynthesisUtterance) {
    this.queue.push(utterance);
    this.start();
  }
  start() {
    if (this.stuck || !this.queue[0]) return;
    this.said.push(this.queue[0].text);
    this.queue[0].onstart?.({} as SpeechSynthesisEvent);
  }
  finish() {
    this.queue.shift()?.onend?.({} as SpeechSynthesisEvent);
  }
  cancel() {
    this.queue.splice(0).forEach((u) => u.onerror?.({} as SpeechSynthesisErrorEvent));
  }
  pause() {
    this.stuck = true;
  }
  resume() {
    if (!this.queue.length || !this.stuck) return;
    this.stuck = false;
    this.start();
  }
}

describe("device engine and pausing", () => {
  let synth: ChromeSpeech;
  let before: SpeechSynthesis;

  beforeEach(() => {
    vi.useFakeTimers();
    synth = new ChromeSpeech();
    before = window.speechSynthesis;
    window.speechSynthesis = synth as unknown as SpeechSynthesis;
    vi.stubGlobal(
      "SpeechSynthesisUtterance",
      class {
        constructor(public text: string) {}
      },
    );
  });
  afterEach(() => {
    vi.useRealTimers();
    vi.unstubAllGlobals();
    window.speechSynthesis = before;
  });

  it("still speaks after a pause between lines", async () => {
    const engine = createDeviceEngine();
    engine.setPaused(true);
    engine.setPaused(false);
    const spoken = engine.speak(line("Ball one."), never());
    await vi.advanceTimersByTimeAsync(0);
    expect(synth.said).toEqual(["Ball one."]);
    synth.finish();
    expect(await spoken).toBe(true);
  });

  it("speaks even when something else left the browser's speech paused", async () => {
    synth.pause();
    const engine = createDeviceEngine();
    void engine.speak(line("Strike two."), never());
    await vi.advanceTimersByTimeAsync(0);
    expect(synth.said).toEqual(["Strike two."]);
  });

  it("says an interrupted line again once play resumes", async () => {
    const engine = createDeviceEngine();
    const spoken = engine.speak(line("Here's the pitch."), never());
    await vi.advanceTimersByTimeAsync(0);
    engine.setPaused(true);
    await vi.advanceTimersByTimeAsync(60_000);
    expect(synth.said).toHaveLength(1);
    engine.setPaused(false);
    await vi.advanceTimersByTimeAsync(200);
    expect(synth.said).toEqual(["Here's the pitch.", "Here's the pitch."]);
    synth.finish();
    expect(await spoken).toBe(true);
  });

  it("drops the line when the booth moves on during the pause", async () => {
    const engine = createDeviceEngine();
    const stop = new AbortController();
    const spoken = engine.speak(line("Too late."), stop.signal);
    await vi.advanceTimersByTimeAsync(0);
    engine.setPaused(true);
    await vi.advanceTimersByTimeAsync(0);
    stop.abort();
    expect(await spoken).toBe(false);
    engine.setPaused(false);
    await vi.advanceTimersByTimeAsync(500);
    expect(synth.said).toHaveLength(1);
  });

  it("picks the line up again after the viewer leaves for another app and returns", async () => {
    const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
    const show = (visible: boolean) => {
      hidden.mockReturnValue(!visible);
      document.dispatchEvent(new Event("visibilitychange"));
    };
    const engine = createDeviceEngine();
    const spoken = engine.speak(line("Two on, two out."), never());
    await vi.advanceTimersByTimeAsync(0);
    show(false);
    // The phone stopped the speech without a word to the page, and left its queue paused.
    synth.pause();
    await vi.advanceTimersByTimeAsync(30_000);
    expect(synth.said).toHaveLength(1);
    show(true);
    await vi.advanceTimersByTimeAsync(200);
    expect(synth.said).toHaveLength(2);
    synth.finish();
    expect(await spoken).toBe(true);
    engine.dispose();
    hidden.mockRestore();
  });

  it("sends the lowered pitch for Walt, in English, also in the browser's own voice", async () => {
    synth.getVoices = () =>
      [
        { name: "Deutsch", lang: "de-DE", default: true },
        { name: "English United States", lang: "en_US" },
      ] as SpeechSynthesisVoice[];
    const sent: { pitch: number; lang: string; chosen: boolean }[] = [];
    synth.start = () => {
      const [utterance] = synth.queue;
      const { pitch, lang, voice } = utterance;
      sent.push({ pitch, lang, chosen: Boolean(voice) });
      utterance.onerror?.({} as SpeechSynthesisErrorEvent);
    };
    const engine = createDeviceEngine();
    for (const text of ["One.", "Two.", "Three."]) await engine.speak(line(text), never());
    expect(sent).toEqual([
      { pitch: 0.6, lang: "en_US", chosen: true },
      { pitch: 0.6, lang: "en_US", chosen: true },
      { pitch: 0.6, lang: "en-US", chosen: false },
    ]);
    engine.dispose();
  });

  it("falls back to the browser's default voice when the chosen one keeps failing", async () => {
    const used: (SpeechSynthesisVoice | null)[] = [];
    synth.start = () => {
      const [utterance] = synth.queue;
      used.push(utterance.voice);
      if (utterance.voice) utterance.onerror?.({} as SpeechSynthesisErrorEvent);
      else utterance.onstart?.({} as SpeechSynthesisEvent);
    };
    const engine = createDeviceEngine();
    expect(await engine.speak(line("One."), never())).toBe(false);
    expect(await engine.speak(line("Two."), never())).toBe(false);
    const spoken = engine.speak(line("Three."), never());
    await vi.advanceTimersByTimeAsync(0);
    synth.finish();
    expect(await spoken).toBe(true);
    expect(used.map(Boolean)).toEqual([true, true, false]);
  });
});
