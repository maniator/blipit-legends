import * as device from "@feat/gameplay/broadcast/commentary/device";
import {
  installNeuralRenderer,
  type NeuralAudio,
  prepareNeuralLine,
} from "@feat/gameplay/broadcast/commentary/neural";
import { playClip, playSamples } from "@feat/gameplay/broadcast/commentary/voiceBank";
import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
  callFlight,
  callInningBreak,
  callWalkup,
  cancelAnnouncements,
  cancelFlight,
  cancelWalkup,
  isAnnouncementPlaying,
  isSpeechPending,
  prepareWalkup,
  previewAnnouncer,
  setAnnouncementVolume,
  speakCommentary,
} from "./announce";

const cancel = vi.fn();
vi.mock("@feat/gameplay/broadcast/commentary/voiceBank", () => ({
  playClip: vi.fn(() => cancel),
  playSamples: vi.fn(() => cancel),
  availableLocalFlight: () => undefined,
  availableClip: (key: string) => (key.endsWith("Alt") && key !== "groundAlt" ? undefined : key),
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

it("keeps the recorded count before the question and forgets an interrupted answer", () => {
  const afterReply = vi.fn();
  const exchange = {
    ...plan,
    afterReply,
    analysis: "I'd take it.",
    handoffMs: 230,
    recordings: { call: "ball30", prompt: "chance", analysis: "green" },
  } as const;
  const clips = vi.mocked(playClip).mock.calls;
  speakCommentary(exchange);
  clips[0][2]();
  vi.advanceTimersByTime(110);
  clips[1][2]();
  vi.advanceTimersByTime(230);
  expect(clips.map(([id]) => id)).toEqual(["ball30", "chance", "green"]);
  cancelAnnouncements();
  clips[2][2]();
  expect(afterReply).not.toHaveBeenCalled();
  speakCommentary(exchange);
  clips[3][2]();
  vi.advanceTimersByTime(110);
  clips[4][2]();
  vi.advanceTimersByTime(230);
  clips[5][2]();
  expect(afterReply).toHaveBeenCalledOnce();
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

it("lets an analyst finish a six-second homer detail but cancels at once on skip", async () => {
  const detail = "A three-run homer for Bryce Long. Lakewood, three to nothing.";
  const take = { samples: new Float32Array(144000).fill(0.1), sampleRate: 24000 };
  uninstall = installNeuralRenderer(async () => take);
  prepareNeuralLine({ role: "analyst", energy: "excited", text: detail });
  await vi.advanceTimersByTimeAsync(1);
  const play = { ...plan, recordings: { call: "bigHomer" as const, detail }, handoffMs: 610 };
  for (const exchangeMs of [undefined, 10000]) {
    speakCommentary({ ...play, exchangeMs });
    await vi.advanceTimersByTimeAsync(1560);
    vi.mocked(playClip).mock.calls.at(-1)![2]();
    await vi.advanceTimersByTimeAsync(610);
    expect(playSamples).toHaveBeenCalledTimes(exchangeMs ? 1 : 0);
    expect(isSpeechPending()).toBe(Boolean(exchangeMs));
    cancelAnnouncements();
    expect(isSpeechPending()).toBe(false);
  }
  expect(cancel).toHaveBeenCalledOnce();
  expect(speak).not.toHaveBeenCalled();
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

it("calls the completed half once, yielding to live calls, the stretch and extras", () => {
  callInningBreak(7, 0);
  callInningBreak(9, 1);
  expect(playClip).not.toHaveBeenCalled();
  callInningBreak(1, 0);
  expect(vi.mocked(playClip).mock.calls[0][0]).toBe("middle1");
  callInningBreak(1, 1);
  expect(playClip).toHaveBeenCalledOnce();
  vi.mocked(playClip).mock.calls[0][2]();
  callInningBreak(1, 1);
  expect(vi.mocked(playClip).mock.calls[1][0]).toBe("end1");
  expect(isSpeechPending()).toBe(false);
});

it("introduces the real next hitter on the PA only after the walk-up begins", async () => {
  const render = vi.fn(async () => wave);
  uninstall = installNeuralRenderer(render);
  const line = "Now batting, shortstop, number 42, Ho-zay Pen-ya.";
  prepareWalkup(line);
  await vi.advanceTimersByTimeAsync(1);
  expect(render).toHaveBeenCalledWith(
    expect.objectContaining({ text: line, role: "lead", pa: true }),
  );
  expect(playSamples).not.toHaveBeenCalled();
  callWalkup({ text: line, name: "Ho-zay Pen-ya" });
  expect(playSamples).toHaveBeenCalledWith(wave, expect.objectContaining({ pa: true, volume: 1 }));
  expect(playClip).not.toHaveBeenCalled();
  expect(isSpeechPending()).toBe(false);
  speakCommentary(plan);
  cancelWalkup();
  expect(cancel).toHaveBeenCalledOnce();
  expect(isSpeechPending()).toBe(true);
});

const alex = { text: "Now batting, Alex.", name: "Alex" };
const reyes = { text: "Now batting, Ana Reyes.", name: "Ana Reyes" };

it("leaves air when no distinct PA voice or actual name is available", () => {
  setAnnouncementVolume(0.75, { lead: { voice: "", level: 0.4 }, analyst: channel });
  callWalkup(alex);
  expect(speak).not.toHaveBeenCalled();
  cancelWalkup();
  callWalkup(undefined);
  cancelWalkup();
  setAnnouncementVolume(0);
  callWalkup(alex);
  expect(playClip).not.toHaveBeenCalled();
});

it("never queues a walk-up over a live call or leaks a late model completion", async () => {
  const result = Promise.withResolvers<NeuralAudio>();
  uninstall = installNeuralRenderer(() => result.promise);
  speakCommentary(plan);
  prepareWalkup(alex.text);
  callWalkup(alex);
  cancelWalkup();
  result.resolve(wave);
  await vi.advanceTimersByTimeAsync(1);
  expect(playClip).toHaveBeenCalledOnce();
  expect(playSamples).not.toHaveBeenCalled();
  expect(isSpeechPending()).toBe(true);
});

it("hands the PA the remaining entrance after the booth finishes with a breath", async () => {
  uninstall = installNeuralRenderer(async () => wave);
  speakCommentary({ ...plan, recordings: { call: "ground" } });
  prepareWalkup(reyes.text);
  callWalkup(reyes, 2500);
  await vi.advanceTimersByTimeAsync(1600);
  expect(playSamples).not.toHaveBeenCalled();
  vi.mocked(playClip).mock.calls[0][2]();
  expect(isSpeechPending()).toBe(false);
  expect(playSamples).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(180);
  expect(playSamples).toHaveBeenCalledWith(wave, expect.objectContaining({ pa: true }));
  expect(isSpeechPending()).toBe(false);
});

const blake = {
  text: "Now batting, number 13, first baseman, Adrian Blake.",
  name: "Adrian Blake",
};
const introduction = { samples: new Float32Array(86601).fill(0.08), sampleRate: 24000 };

// The sacrifice fly and reply take 5.4 s of an 8.9 s changeover. The new
// hitter enters 25% into that changeover, with 1.25 s of rest to follow.
async function afterSacrificeFly(rest = 1250) {
  speakCommentary({ ...plan, recordings: { call: "fly" } });
  prepareWalkup(blake.text);
  await vi.advanceTimersByTimeAsync(2225);
  callWalkup(blake, 6675, rest);
  await vi.advanceTimersByTimeAsync(3175);
  expect(playSamples).not.toHaveBeenCalled();
  vi.mocked(playClip).mock.calls[0][2]();
  await vi.advanceTimersByTimeAsync(169);
  expect(playSamples).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(1);
}

it("fits Blake's full 3.61 s PA in the existing rest without holding the pitch", async () => {
  uninstall = installNeuralRenderer(async () => introduction);
  await afterSacrificeFly();
  expect(playSamples).toHaveBeenCalledExactlyOnceWith(
    introduction,
    expect.objectContaining({ pa: true }),
  );
  expect(isSpeechPending()).toBe(false);
  await vi.advanceTimersByTimeAsync(3330);
  cancelWalkup({ allowFinish: true });
  expect(isAnnouncementPlaying()).toBe(true);
  expect(isSpeechPending()).toBe(false);
  expect(cancel).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(280);
  vi.mocked(playSamples).mock.calls[0][1].done();
  expect(isAnnouncementPlaying()).toBe(false);
  expect(speak).not.toHaveBeenCalled();
});

function parkVoice() {
  return vi
    .spyOn(device, "getDeviceVoices")
    .mockReturnValue([
      { localService: true, lang: "en-US", voiceURI: "park" } as SpeechSynthesisVoice,
    ]);
}

it.each(["no rest", "too long", "not ready", "mixer failed"] as const)(
  "omits a late PA rather than starting an unbounded device fallback (%s)",
  async (reason) => {
    const voice = parkVoice();
    try {
      if (reason !== "not ready")
        uninstall = installNeuralRenderer(async () =>
          reason === "too long"
            ? { ...introduction, samples: new Float32Array(120000).fill(0.08) }
            : introduction,
        );
      if (reason === "mixer failed") vi.mocked(playSamples).mockReturnValueOnce(undefined);
      await afterSacrificeFly(reason === "no rest" ? 0 : 1250);
      if (reason !== "mixer failed") expect(playSamples).not.toHaveBeenCalled();
      expect(isAnnouncementPlaying()).toBe(false);
      expect(isSpeechPending()).toBe(false);
      expect(speak).not.toHaveBeenCalled();
    } finally {
      voice.mockRestore();
    }
  },
);

const hunt = { text: "Now batting, designated hitter, number 12, Lee Hunt.", name: "Lee Hunt" };

it("protects the name after a two-second device startup at the seventh-inning stretch", () => {
  const voice = parkVoice();
  try {
    callWalkup(hunt, 3974);
    expect(speak).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ text: "Lee Hunt." }));
    const line = speak.mock.calls[0][0];
    expect(isSpeechPending()).toBe(false);
    vi.advanceTimersByTime(2032);
    line.onstart?.(new Event("start") as SpeechSynthesisEvent);
    vi.advanceTimersByTime(1400);
    expect(isAnnouncementPlaying()).toBe(true);
    line.onend?.(new Event("end") as SpeechSynthesisEvent);
    vi.advanceTimersByTime(1000);
    expect(isAnnouncementPlaying()).toBe(false);
    expect(window.speechSynthesis.cancel).not.toHaveBeenCalled();
  } finally {
    voice.mockRestore();
  }
});

it("rechecks the native PA budget after a live call and withdraws a stalled device", () => {
  const voice = parkVoice();
  try {
    speakCommentary({ ...plan, recordings: { call: "fly" } });
    callWalkup(hunt, 6675);
    vi.advanceTimersByTime(2500);
    vi.mocked(playClip).mock.calls[0][2]();
    vi.advanceTimersByTime(169);
    expect(speak).not.toHaveBeenCalled();
    vi.advanceTimersByTime(1);
    expect(speak).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ text: "Lee Hunt." }));
    expect(isSpeechPending()).toBe(false);
    vi.advanceTimersByTime(2600);
    expect(window.speechSynthesis.cancel).toHaveBeenCalledOnce();
    expect(isAnnouncementPlaying()).toBe(false);
  } finally {
    voice.mockRestore();
  }
});

it("releases the queued PA on a rapid skip without interrupting its replacement", () => {
  const voice = parkVoice();
  try {
    callWalkup(hunt, 4140);
    vi.advanceTimersByTime(50);
    cancelWalkup();
    speakCommentary(plan);
    vi.advanceTimersByTime(4200);
    expect(speak).toHaveBeenCalledOnce();
    expect(window.speechSynthesis.cancel).toHaveBeenCalledOnce();
    expect(isSpeechPending()).toBe(true);
    expect(cancel).not.toHaveBeenCalled();
  } finally {
    voice.mockRestore();
  }
});

it("drops the waiting name when the broadcast is hidden during the handoff", () => {
  const voice = parkVoice();
  const hidden = vi.spyOn(document, "hidden", "get").mockReturnValue(false);
  try {
    speakCommentary({ ...plan, recordings: { call: "fly" } });
    callWalkup(hunt, 6675);
    vi.mocked(playClip).mock.calls[0][2]();
    hidden.mockReturnValue(true);
    vi.advanceTimersByTime(200);
    hidden.mockReturnValue(false);
    vi.advanceTimersByTime(6675);
    expect(speak).not.toHaveBeenCalled();
    expect(isAnnouncementPlaying()).toBe(false);
  } finally {
    hidden.mockRestore();
    voice.mockRestore();
  }
});

it("still uses a distinct device fallback when the whole entrance is available", () => {
  const voice = parkVoice();
  try {
    callWalkup(blake, 6675, 1250);
    expect(speak).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ text: blake.text }));
    expect(isSpeechPending()).toBe(false);
    cancelWalkup({ allowFinish: true });
    expect(isAnnouncementPlaying()).toBe(false);
  } finally {
    voice.mockRestore();
  }
});

it.each(["skip", "pause", "pitch"] as const)(
  "cancels a PA using the rest on %s",
  async (reason) => {
    uninstall = installNeuralRenderer(async () => introduction);
    await afterSacrificeFly();
    expect(playSamples).toHaveBeenCalledOnce();
    if (reason === "skip") cancelWalkup();
    if (reason === "pause") cancelAnnouncements();
    if (reason === "pitch") speakCommentary(plan);
    expect(cancel).toHaveBeenCalledOnce();
    expect(isSpeechPending()).toBe(reason === "pitch");
  },
);

it.each(["late", "skip", "pitch"] as const)("drops a pending PA name on %s", async (reason) => {
  uninstall = installNeuralRenderer(async () => wave);
  speakCommentary({ ...plan, recordings: { call: "ground" } });
  prepareWalkup(reyes.text);
  callWalkup(reyes, 2500);
  await vi.advanceTimersByTimeAsync(reason === "late" ? 2400 : 100);
  vi.mocked(playClip).mock.calls[0][2]();
  if (reason === "skip") cancelWalkup();
  if (reason === "pitch") speakCommentary(plan);
  await vi.advanceTimersByTimeAsync(200);
  expect(playSamples).not.toHaveBeenCalled();
});

it("rotates matching takes on repeat plays without changing the result", () => {
  for (const expected of ["ground", "groundAlt", "ground"]) {
    speakCommentary({ ...plan, recordings: { call: "ground" } });
    const call = vi.mocked(playClip).mock.calls.at(-1)!;
    expect(call[0]).toBe(expected);
    call[2]();
  }
});

it("keeps side changes with the lead and discards a skipped handoff", () => {
  const side = { ...plan, recordings: { call: "ground", follow: "stretch" } } as const;
  speakCommentary(side);
  vi.mocked(playClip).mock.calls[0][2]();
  expect(isSpeechPending()).toBe(true);
  vi.advanceTimersByTime(600);
  expect(vi.mocked(playClip).mock.calls[1][0]).toBe("stretch");
  vi.mocked(playClip).mock.calls[1][2]();
  expect(isSpeechPending()).toBe(false);
  speakCommentary(side);
  vi.mocked(playClip).mock.calls[2][2]();
  cancelAnnouncements();
  vi.advanceTimersByTime(600);
  expect(playClip).toHaveBeenCalledTimes(3);
});
