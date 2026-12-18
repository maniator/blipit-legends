import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
  callTradition,
  cancelAnnouncements,
  cancelTradition,
  isAnnouncementPlaying,
  isSpeechPending,
  previewAnnouncer,
  setAnnouncementVolume,
  speakCommentary,
} from "./announce";

const synth = window.speechSynthesis;
const speak = vi.mocked(synth.speak);
const reload = vi
  .mocked(synth.addEventListener)
  .mock.calls.find(([name]) => name === "voiceschanged")?.[1] as () => void;
const voice = (name: string, lang = "en-US", primary = false) => ({
  name,
  lang,
  localService: true,
  default: primary,
  voiceURI: name,
});
const channels = {
  lead: { voice: "", level: 1 },
  analyst: { voice: "", level: 1 },
};
const plan = { call: "A double!", analysis: "Two away.", delayMs: 0, energy: "normal" as const };
const finish = (u: SpeechSynthesisUtterance) => u.onend?.({} as SpeechSynthesisEvent);

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  vi.mocked(synth.getVoices).mockReturnValue([
    voice("British default", "en-GB", true),
    voice("US standard"),
    voice("US Female Enhanced"),
    voice("US Male Natural", "en_US"),
    { ...voice("Online"), localService: false },
  ]);
  reload();
  setAnnouncementVolume(1, channels);
});
afterEach(() => {
  cancelAnnouncements();
  setAnnouncementVolume(1, channels);
  vi.mocked(synth.getVoices).mockReturnValue([]);
  reload();
  vi.useRealTimers();
});

it("pairs distinct local American voices even with a foreign system default", () => {
  speakCommentary(plan);
  expect(speak.mock.calls[0][0].voice?.name).toBe("US Male Natural");
  finish(speak.mock.calls[0][0]);
  vi.advanceTimersByTime(400);
  expect(speak.mock.calls[1][0].voice?.name).toBe("US Female Enhanced");
});

it("honors independent choices and multiplies both levels by the master", () => {
  setAnnouncementVolume(0.5, {
    lead: { voice: "US standard", level: 0.2 },
    analyst: { voice: "US Male Natural", level: 0.6 },
  });
  speakCommentary(plan);
  expect(speak.mock.calls[0][0]).toMatchObject({ volume: 0.1, voice: { name: "US standard" } });
  finish(speak.mock.calls[0][0]);
  vi.advanceTimersByTime(400);
  expect(speak.mock.calls[1][0]).toMatchObject({ volume: 0.3, voice: { name: "US Male Natural" } });
  setAnnouncementVolume(0.5, { ...channels, analyst: { voice: "US Male Natural", level: 0 } });
  expect(isSpeechPending()).toBe(false);
  expect(synth.cancel).toHaveBeenCalledOnce();
});

it("allows analyst only, and leaves no artificial pause when both voices are muted", () => {
  const muted = { voice: "", level: 0 };
  setAnnouncementVolume(1, { ...channels, lead: muted });
  speakCommentary(plan);
  expect(speak).toHaveBeenCalledOnce();
  expect(speak.mock.calls[0][0].text).toBe(plan.analysis);
  finish(speak.mock.calls[0][0]);
  setAnnouncementVolume(1, { lead: muted, analyst: muted });
  speakCommentary({ ...plan, delayMs: 300 });
  expect(isSpeechPending()).toBe(false);
});

it("previews the selected voice, yields to gameplay and ignores a stale Stop button", () => {
  const onFinish = vi.fn();
  setAnnouncementVolume(0.75, { ...channels, analyst: { level: 0.4, voice: "US standard" } });
  const stop = previewAnnouncer("analyst", { recorded: false, onFinish });
  expect(speak.mock.calls[0][0].voice?.name).toBe("US standard");
  expect(speak.mock.calls[0][0].volume).toBeCloseTo(0.3);
  expect(isSpeechPending()).toBe(false);
  expect(isAnnouncementPlaying()).toBe(true);
  speakCommentary(plan);
  expect(onFinish).toHaveBeenCalledOnce();
  stop();
  finish(speak.mock.calls[0][0]);
  expect(isSpeechPending()).toBe(true);
  expect(speak.mock.calls[1][0].text).toBe(plan.call);
});

it("never interrupts an outcome or unmutes the master to audition a voice", () => {
  const onFinish = vi.fn();
  speakCommentary({ ...plan, delayMs: 250 });
  previewAnnouncer("lead", { recorded: false, onFinish });
  expect(onFinish).toHaveBeenCalledWith("busy");
  expect(speak).not.toHaveBeenCalled();
  setAnnouncementVolume(0);
  previewAnnouncer("analyst", { recorded: false, onFinish });
  expect(onFinish).toHaveBeenLastCalledWith("muted");
  expect(speak).not.toHaveBeenCalled();
});

it("reports a blocked or stalled preview without leaving the speech gate open", () => {
  const onFinish = vi.fn();
  speak.mockImplementationOnce(() => {
    throw new Error("blocked");
  });
  previewAnnouncer("lead", { recorded: false, onFinish });
  expect(onFinish).toHaveBeenCalledWith("unavailable");
  previewAnnouncer("analyst", { recorded: false, onFinish });
  vi.advanceTimersByTime(7900);
  expect(onFinish).toHaveBeenCalledTimes(2);
  expect(onFinish).toHaveBeenLastCalledWith("unavailable");
  expect(isAnnouncementPlaying()).toBe(false);
});

it("finishes the third-out call before the stretch and cancels skipped interludes", () => {
  speakCommentary(plan);
  callTradition("stretch");
  expect(speak).toHaveBeenCalledOnce();
  finish(speak.mock.calls[0][0]);
  vi.advanceTimersByTime(200);
  expect(speak.mock.calls[1][0].text).toMatch(/stretch/);
  expect(isSpeechPending()).toBe(false);
  const stale = speak.mock.calls[1][0];
  cancelTradition();
  speakCommentary(plan);
  callTradition("extras");
  cancelTradition();
  finish(stale);
  finish(speak.mock.calls[2][0]);
  vi.advanceTimersByTime(400);
  expect(speak.mock.calls[3][0].text).toEqual(plan.analysis);
});

it("never rolls a delayed extra-inning call into the next play", () => {
  speakCommentary(plan);
  callTradition("extras");
  finish(speak.mock.calls[0][0]);
  cancelTradition();
  vi.advanceTimersByTime(750);
  expect(speak).toHaveBeenCalledOnce();
  callTradition("pregame");
  expect(speak.mock.calls[1][0].text).toMatch(/Grant Ellis with Tess Morgan/);
  speakCommentary(plan);
  cancelTradition();
  expect(isSpeechPending()).toBe(true);
});

it("introduces both people in Classic and yields a break to a live pitch", () => {
  callTradition("pregame", true);
  expect(isSpeechPending()).toBe(true);
  expect(speak.mock.calls[0][0].text).toContain("Grant Ellis with Tess Morgan");
  finish(speak.mock.calls[0][0]);
  vi.advanceTimersByTime(220);
  expect(speak.mock.calls[1][0].text).toContain("Grant");
  finish(speak.mock.calls[1][0]);
  expect(isSpeechPending()).toBe(false);
  callTradition("bullpen");
  finish(speak.mock.calls[2][0]);
  speakCommentary(plan);
  vi.advanceTimersByTime(500);
  expect(speak).toHaveBeenCalledTimes(4);
  expect(speak.mock.calls[3][0].text).toEqual(plan.call);
});
