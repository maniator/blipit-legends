import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { closeMic, onAir, takeMic, updateMix } from "./microphone";
import { installNeuralRenderer, type NeuralAudio, prepareNeuralLine } from "./neural";
import { setActivePairing } from "./personalities";
import { playClip, playSamples } from "./voiceBank";

vi.mock("./voiceBank", () => ({
  playClip: vi.fn(() => () => {}),
  availableClip: (name: string, seconds = Infinity) =>
    ["double", "walkOff", "gone", "disbelief"].includes(name) && seconds >= 1 ? name : undefined,
  playSamples: vi.fn(() => () => {}),
  volumeBooth: vi.fn(),
}));

const wave = { samples: new Float32Array(7200).fill(0.2), sampleRate: 24000 };
const lead = { role: "lead", text: "A double for Flores!", energy: "excited" } as const;
const finish = vi.fn();
let uninstall: () => void;
let job: ReturnType<typeof Promise.withResolvers<NeuralAudio>>;

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
  job = Promise.withResolvers<NeuralAudio>();
  uninstall = installNeuralRenderer(() => job.promise);
});
afterEach(() => {
  closeMic();
  updateMix(1);
  uninstall();
  setActivePairing("classic");
  vi.useRealTimers();
});

it("holds the mic briefly for an important call already rendering, at the latest volume", async () => {
  prepareNeuralLine(lead);
  takeMic({ ...lead, clip: "double", finish });
  expect(onAir()).toBe(true);
  expect(playClip).not.toHaveBeenCalled();
  await vi.advanceTimersByTimeAsync(300);
  updateMix(0.6);
  job.resolve(wave);
  await vi.advanceTimersByTimeAsync(1000);
  expect(playSamples).toHaveBeenCalledExactlyOnceWith(
    wave,
    expect.objectContaining({ volume: 0.6 }),
  );
  expect(playClip).not.toHaveBeenCalled();
});

it.each([
  ["lead", 720],
  ["analyst", 300],
] as const)(
  "falls back once at the %s deadline without a late second reading",
  async (role, ms) => {
    const line = { ...lead, role };
    prepareNeuralLine(line);
    takeMic({ ...line, clip: "double", finish });
    await vi.advanceTimersByTimeAsync(ms - 1);
    expect(playClip).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(playClip).toHaveBeenCalledOnce();
    job.resolve(wave);
    await vi.advanceTimersByTimeAsync(1500);
    expect(playSamples).not.toHaveBeenCalled();
    expect(playClip).toHaveBeenCalledOnce();
  },
);

it.each([
  [9900, 720],
  [5700, 580],
  [4200, 300],
])(
  "keeps a scoring reply inside its %i ms budget and never repeats the fallback",
  async (remaining, wait) => {
    const line = { ...lead, role: "analyst" as const };
    prepareNeuralLine(line);
    takeMic({
      ...line,
      scoreReply: true,
      deadline: performance.now() + remaining,
      clip: "double",
      finish,
    });
    await vi.advanceTimersByTimeAsync(wait - 1);
    expect(playClip).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(playClip).toHaveBeenCalledOnce();
    job.resolve(wave);
    await vi.advanceTimersByTimeAsync(1000);
    expect(playSamples).not.toHaveBeenCalled();
    expect(playClip).toHaveBeenCalledOnce();
  },
);

it("uses the short matching take when a rendered 4.77s answer would be clipped after 4 seconds", async () => {
  const line = { ...lead, role: "analyst" as const };
  prepareNeuralLine(line);
  takeMic({ ...line, clip: "double", deadline: performance.now() + 4250, finish });
  await vi.advanceTimersByTimeAsync(250);
  job.resolve({ samples: new Float32Array(114504).fill(0.1), sampleRate: 24000 });
  await vi.advanceTimersByTimeAsync(300);
  expect(playClip).toHaveBeenCalledOnce();
  expect(playSamples).not.toHaveBeenCalled();
  expect(window.speechSynthesis.speak).not.toHaveBeenCalled();
});

it("leaves air instead of cutting a two-digit jersey number in half", async () => {
  const line = { ...lead, role: "analyst" as const, text: "Marco Moreno, number twenty one." };
  prepareNeuralLine(line);
  takeMic({ ...line, deadline: performance.now() + 5766, finish });
  job.resolve({ samples: new Float32Array(157920).fill(0.1), sampleRate: 24000 });
  await vi.advanceTimersByTimeAsync(300);
  expect(playSamples).not.toHaveBeenCalled();
  expect(window.speechSynthesis.speak).not.toHaveBeenCalled();
  expect(finish).toHaveBeenCalledWith(false, false);
});

it("revokes the mic on pause or skip even if a job completes in the same tick", async () => {
  prepareNeuralLine(lead);
  takeMic({ ...lead, clip: "double", finish });
  job.resolve(wave);
  closeMic();
  await vi.advanceTimersByTimeAsync(1600);
  expect(playSamples).not.toHaveBeenCalled();
  expect(playClip).not.toHaveBeenCalled();
  expect(finish).not.toHaveBeenCalled();
  expect(onAir()).toBe(false);
});

it("never stalls for a routine matching take, an unprepared line, or the park PA", () => {
  const routine = { ...lead, energy: "calm" } as const;
  prepareNeuralLine(routine);
  takeMic({ ...routine, clip: "double", finish });
  expect(playClip).toHaveBeenCalledOnce();
  closeMic();
  takeMic({ ...lead, clip: "double", finish });
  expect(playClip).toHaveBeenCalledTimes(2);
  closeMic();
  prepareNeuralLine({ ...lead, pa: true });
  takeMic({ ...lead, pa: true, finish });
  expect(onAir()).toBe(false);
});

it("keeps the selected alternate for a count that lacks matching recorded voices", async () => {
  const line = { ...lead, energy: "calm" } as const;
  setActivePairing("alternate");
  prepareNeuralLine(line);
  takeMic({ ...line, clip: "ball10", finish });
  job.resolve(wave);
  await vi.advanceTimersByTimeAsync(1000);
  expect(playSamples).toHaveBeenCalledOnce();
  expect(playClip).not.toHaveBeenCalled();
});

it.each(["lead", "analyst"] as const)(
  "plays the directed %s take on the reveal, even with the plain reading already rendered",
  async (role) => {
    const line = { ...lead, role };
    const clip = role === "lead" ? "walkOff" : "disbelief";
    prepareNeuralLine(line);
    job.resolve(wave);
    await vi.advanceTimersByTimeAsync(1);
    takeMic({ ...line, clip, finish });
    expect(playSamples).not.toHaveBeenCalled();
    expect(playClip).toHaveBeenCalledExactlyOnceWith(clip, 1, expect.any(Function));
    vi.mocked(playClip).mock.calls[0][2]();
    expect(finish).toHaveBeenCalledWith(true, true);
  },
);

it("doesn't wait on a pending name to call a home run or replay it when the worker finishes", async () => {
  prepareNeuralLine(lead);
  takeMic({ ...lead, clip: "gone", finish });
  expect(playClip).toHaveBeenCalledOnce();
  job.resolve(wave);
  await vi.advanceTimersByTimeAsync(1000);
  expect(playSamples).not.toHaveBeenCalled();
  expect(playClip).toHaveBeenCalledOnce();
});

it("retains the name if a directed take is missing or the remaining time is too short", async () => {
  prepareNeuralLine(lead);
  job.resolve(wave);
  await vi.advanceTimersByTimeAsync(1);
  vi.mocked(playClip).mockReturnValueOnce(undefined);
  takeMic({ ...lead, clip: "gone", finish });
  expect(playClip).toHaveBeenCalledOnce();
  expect(playSamples).toHaveBeenCalledOnce();
  closeMic();
  takeMic({ ...lead, clip: "gone", deadline: performance.now() + 670, finish });
  expect(playClip).toHaveBeenCalledOnce();
  expect(playSamples).toHaveBeenCalledTimes(2);
});

it("respects an explicit voice and ignores stale clip callbacks after a switch", () => {
  takeMic({ ...lead, clip: "walkOff", finish });
  const late = vi.mocked(playClip).mock.calls[0][2];
  closeMic();
  const channel = { voice: "", level: 1 };
  try {
    updateMix(1, { lead: { ...channel, voice: "device" }, analyst: channel });
    takeMic({ ...lead, clip: "walkOff", finish });
    late();
    expect(playClip).toHaveBeenCalledOnce();
    expect(window.speechSynthesis.speak).toHaveBeenCalledExactlyOnceWith(
      expect.objectContaining({ text: lead.text }),
    );
    expect(finish).not.toHaveBeenCalled();
  } finally {
    updateMix(1, { lead: channel, analyst: channel });
  }
});
