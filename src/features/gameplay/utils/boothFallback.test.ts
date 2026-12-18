import {
  installNeuralRenderer,
  type NeuralAudio,
} from "@feat/gameplay/broadcast/commentary/neural";
import { playClip, playSamples } from "@feat/gameplay/broadcast/commentary/voiceBank";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
  callFlight,
  cancelAnnouncements,
  cancelFlight,
  isSpeechPending,
  previewAnnouncer,
  setAnnouncementVolume,
  speakCommentary,
} from "./announce";

const cancel = vi.fn();
vi.mock("@feat/gameplay/broadcast/commentary/voiceBank", () => ({
  playClip: vi.fn(() => cancel),
  playSamples: vi.fn(() => cancel),
  availableClip: (key: string) => key,
  volumeBooth: vi.fn(),
}));
const speak = vi.mocked(window.speechSynthesis.speak);
const channel = { voice: "", level: 1 };
const silent = { voice: "", level: 0 };
const plan = {
  call: "A solo home run. The Pines win, two to one!",
  delayMs: 0,
  energy: "excited",
  recordings: { call: "walkOffHomer", detail: "The Pines walk it off, two to one!" },
} as const;
const wave = { samples: new Float32Array(4800).fill(0.08), sampleRate: 24000 };
let uninstall: (() => void) | undefined;

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  setAnnouncementVolume(1, { lead: channel, analyst: channel });
});
afterEach(() => {
  cancelAnnouncements();
  uninstall?.();
  vi.useRealTimers();
});

it("uses the active announcer for the final score even with the partner muted", () => {
  setAnnouncementVolume(1, { lead: silent, analyst: channel });
  speakCommentary(plan);
  expect(playClip).not.toHaveBeenCalled();
  expect(speak.mock.calls[0]?.[0].text).toBe(plan.recordings.detail);
  cancelAnnouncements();
  speak.mockClear();
  setAnnouncementVolume(1, { lead: channel, analyst: silent });
  speakCommentary(plan);
  vi.mocked(playClip).mock.calls[0][2]();
  vi.advanceTimersByTime(650);
  expect(speak.mock.calls[0]?.[0].text).toBe(plan.recordings.detail);
});

it("uses the ordinary full call exactly once if the studio pack misses its deadline", () => {
  vi.mocked(playClip).mockReturnValueOnce(undefined);
  speakCommentary(plan);
  expect(speak.mock.calls[0][0].text).toBe(plan.call);
  speak.mock.calls[0][0].onend?.({} as SpeechSynthesisEvent);
  vi.advanceTimersByTime(650);
  expect(speak).toHaveBeenCalledOnce();
  expect(isSpeechPending()).toBe(false);
});

it("cancels an in-flight reaction without canceling the eventual outcome", () => {
  callFlight("deepFlight");
  expect(playClip).toHaveBeenCalledWith("deepFlight", 1, expect.any(Function));
  expect(isSpeechPending()).toBe(false);
  cancelFlight();
  callFlight("inTheGap");
  const stale = vi.mocked(playClip).mock.calls[1][2];
  speakCommentary(plan);
  expect(cancel).toHaveBeenCalledTimes(2);
  cancelFlight();
  stale();
  expect(isSpeechPending()).toBe(true);
  callFlight("deepFlight");
  expect(playClip).toHaveBeenCalledTimes(3);
});

it("auditions a name through the optional neural renderer and yields to live gameplay", async () => {
  const render = vi.fn(async () => wave);
  const onFinish = vi.fn();
  uninstall = installNeuralRenderer(render);
  previewAnnouncer("lead", { recorded: true, text: "Yoo-nis", onFinish });
  expect(render).toHaveBeenCalledWith(expect.objectContaining({ text: "Yoo-nis", role: "lead" }));
  expect(isSpeechPending()).toBe(false);
  await vi.advanceTimersByTimeAsync(1);
  expect(playClip).not.toHaveBeenCalled();
  expect(playSamples).toHaveBeenCalledOnce();
  expect(speak).not.toHaveBeenCalled();
  speakCommentary(plan);
  expect(cancel).toHaveBeenCalledOnce();
  expect(onFinish).toHaveBeenCalledOnce();
});

it("discards a generating preview on Stop and cannot speak after a late completion", async () => {
  const next = Promise.withResolvers<NeuralAudio>();
  uninstall = installNeuralRenderer(() => next.promise);
  const onFinish = vi.fn();
  const stop = previewAnnouncer("analyst", { recorded: true, text: "Kay-Lin", onFinish });
  stop();
  next.resolve(wave);
  await vi.advanceTimersByTimeAsync(10);
  expect(playClip).not.toHaveBeenCalled();
  expect(playSamples).not.toHaveBeenCalled();
  expect(speak).not.toHaveBeenCalled();
  expect(onFinish).toHaveBeenCalledOnce();
});
