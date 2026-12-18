import { afterEach, beforeEach, expect, it, vi } from "vitest";

import { closeMic, onAir, takeMic, updateMix } from "./microphone";
import { installNeuralRenderer, type NeuralAudio, prepareNeuralLine } from "./neural";
import { setActivePairing } from "./personalities";
import { playClip, playSamples } from "./voiceBank";

vi.mock("./voiceBank", () => ({
  playClip: vi.fn(() => () => {}),
  availableClip: (name: string) => (name === "double" ? name : undefined),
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
