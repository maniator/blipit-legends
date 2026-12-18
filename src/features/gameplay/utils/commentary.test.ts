import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

import {
  announce,
  cancelAnnouncements,
  isAnnouncementPlaying,
  isSpeechPending,
  setAnnouncementVolume,
  setSpeechRate,
  speakCommentary,
} from "./announce";

const synth = window.speechSynthesis;
const speak = vi.mocked(synth.speak);
const refresh = vi
  .mocked(synth.addEventListener)
  .mock.calls.find(([name]) => name === "voiceschanged")?.[1] as () => void;
const local = (name: string, primary = false) => ({
  name,
  lang: "en-US",
  default: primary,
  localService: true,
  voiceURI: name,
});
const plan = {
  call: "A grand slam!",
  analysis: "The visitors take the lead.",
  energy: "excited" as const,
  delayMs: 200,
};
const finish = (voice: SpeechSynthesisUtterance) => voice.onend?.({} as SpeechSynthesisEvent);

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  setAnnouncementVolume(0.5);
  setSpeechRate(700);
});
afterEach(() => {
  cancelAnnouncements();
  vi.mocked(synth.getVoices).mockReturnValue([]);
  refresh();
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe("one live commentary exchange", () => {
  it("waits for the play and for the first voice to finish, with a breath before the local analyst", () => {
    vi.mocked(synth.getVoices).mockReturnValue([
      { ...local("Network"), localService: false },
      local("Second"),
      local("First", true),
    ]);
    refresh();
    speakCommentary(plan);
    expect(isSpeechPending()).toBe(true);
    expect(isAnnouncementPlaying()).toBe(false);
    vi.advanceTimersByTime(199);
    expect(speak).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    const lead = speak.mock.calls[0][0];
    expect(isAnnouncementPlaying()).toBe(true);
    expect(lead).toMatchObject({ text: plan.call, voice: { name: "First" }, volume: 0.5 });
    vi.advanceTimersByTime(2500);
    expect(speak).toHaveBeenCalledOnce();
    finish(lead);
    expect(isAnnouncementPlaying()).toBe(false);
    expect(isSpeechPending()).toBe(true);
    expect(speak).toHaveBeenCalledOnce();
    vi.advanceTimersByTime(500);
    const second = speak.mock.calls[1][0];
    expect(second).toMatchObject({ text: plan.analysis, voice: { name: "Second" } });
    expect(second.pitch).toBeLessThan(lead.pitch);
    expect(second.rate).toBeLessThan(lead.rate);
    expect(isAnnouncementPlaying()).toBe(true);
    finish(second);
    expect(isAnnouncementPlaying()).toBe(false);
    expect(isSpeechPending()).toBe(false);
    expect(vi.getTimerCount()).toBe(0);
  });

  it("keeps a single English voice usable for both roles", () => {
    vi.mocked(synth.getVoices).mockReturnValue([local("Solo")]);
    refresh();
    speakCommentary(plan);
    vi.advanceTimersByTime(200);
    finish(speak.mock.calls[0][0]);
    vi.advanceTimersByTime(500);
    const [first, second] = speak.mock.calls;
    expect(first[0].voice).toBe(second[0].voice);
    expect(first[0].pitch).not.toBe(second[0].pitch);
  });

  it("drops old speech, including stale end callbacks, when a newer play supersedes it", () => {
    speakCommentary(plan);
    vi.advanceTimersByTime(200);
    const old = speak.mock.calls[0][0].onend!;
    speakCommentary({ ...plan, call: "A new play.", analysis: undefined });
    old.call(speak.mock.calls[0][0], {} as SpeechSynthesisEvent);
    vi.advanceTimersByTime(600);
    expect(speak.mock.calls.map(([u]) => u.text)).toEqual([plan.call, "A new play."]);
    expect(synth.cancel).toHaveBeenCalledOnce();
  });

  it("never interleaves raw announcements, and muting cancels the analyst", () => {
    announce("old log");
    speakCommentary(plan);
    vi.advanceTimersByTime(200);
    announce("new log");
    finish(speak.mock.calls[0][0]);
    setAnnouncementVolume(0);
    speakCommentary(plan);
    vi.runAllTimers();
    expect(speak.mock.calls.map(([u]) => u.text)).toEqual([plan.call]);
    expect(isSpeechPending()).toBe(false);
  });

  it("releases the autoplay gate on synthesis error, a throwing platform, or a missing voice API", () => {
    speakCommentary(plan);
    vi.advanceTimersByTime(200);
    speak.mock.calls[0][0].onerror?.({} as SpeechSynthesisErrorEvent);
    expect(isSpeechPending()).toBe(false);
    speak.mockImplementationOnce(() => {
      throw new Error("denied");
    });
    speakCommentary(plan);
    vi.runAllTimers();
    expect(isSpeechPending()).toBe(false);
    vi.stubGlobal("SpeechSynthesisUtterance", undefined);
    speakCommentary(plan);
    expect(isSpeechPending()).toBe(false);
  });

  it("abandons a silent platform before the eight-second scheduler bound", () => {
    speakCommentary(plan);
    vi.advanceTimersByTime(7900);
    expect(synth.cancel).toHaveBeenCalledOnce();
    expect(isSpeechPending()).toBe(false);
    expect(speak).toHaveBeenCalledOnce();
  });
});

it("starts the speech timeout at the call, not at the beginning of a long play", () => {
  speakCommentary({ ...plan, delayMs: 6000 });
  vi.advanceTimersByTime(5900);
  expect(isSpeechPending()).toBe(true);
  expect(speak).not.toHaveBeenCalled();
  vi.advanceTimersByTime(3500);
  expect(speak).toHaveBeenCalledOnce();
  expect(isSpeechPending()).toBe(true);
  finish(speak.mock.calls[0][0]);
  vi.advanceTimersByTime(500);
  expect(speak.mock.calls[1][0].text).toBe(plan.analysis);
  vi.advanceTimersByTime(4000);
  expect(isSpeechPending()).toBe(false);
});

it("keeps lead voice rate aligned with the selected speed in both modes", () => {
  const rates = [9000, 6500, 2200, 1200, 700, 150].map((interval) => {
    setSpeechRate(interval);
    speakCommentary({ ...plan, delayMs: 0 });
    return speak.mock.calls.at(-1)![0].rate;
  });
  expect(rates.slice(0, 3)).toEqual(rates.slice(3));
  expect(rates[0]).toBeLessThan(rates[1]);
  expect(rates[1]).toBeLessThan(rates[2]);
});

it("ignores a stuck synthesizer after cancel until native flags clear", () => {
  const busy = synth as SpeechSynthesis & { speaking: boolean };
  speakCommentary(plan);
  vi.advanceTimersByTime(200);
  busy.speaking = true;
  cancelAnnouncements();
  expect(isSpeechPending()).toBe(false);
  busy.speaking = false;
  expect(isSpeechPending()).toBe(false);
});

it("falls back to the browser voice if installed voice enumeration is unavailable", () => {
  vi.mocked(synth.getVoices).mockImplementationOnce(() => {
    throw new Error("not supported");
  });
  refresh();
  speakCommentary(plan);
  vi.advanceTimersByTime(200);
  expect(speak.mock.calls[0][0]).toMatchObject({ text: plan.call, voice: null, lang: "en-US" });
});
