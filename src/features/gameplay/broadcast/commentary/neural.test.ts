import { afterEach, beforeEach, expect, it, vi } from "vitest";

import {
  installNeuralRenderer,
  type NeuralAudio,
  type NeuralRequest,
  prepareNeuralExchange,
  prepareNeuralLine,
  tryNeuralLine,
} from "./neural";
import { getBoothStatus, playSamples } from "./voiceBank";

vi.mock("./voiceBank", () => ({
  playSamples: vi.fn(() => () => {}),
  getBoothStatus: vi.fn(() => "ready"),
}));

const lead = { role: "lead", text: "Morgan takes first.", energy: "calm" } as const;
const wave = { samples: new Float32Array(4800).fill(0.08), sampleRate: 24000 };
const delivery = { volume: 0.5, done: vi.fn() };
let uninstall: () => void;

beforeEach(() => {
  vi.useFakeTimers();
  vi.clearAllMocks();
});
afterEach(() => {
  uninstall?.();
  vi.useRealTimers();
});

it("only renders the two known lines, never playing a sample before the matching reveal", async () => {
  const render = vi.fn(async (_request: NeuralRequest) => wave);
  expect(tryNeuralLine(lead, delivery)).toBeUndefined();
  uninstall = installNeuralRenderer(render);
  prepareNeuralLine(lead);
  prepareNeuralLine(lead);
  expect(render).toHaveBeenCalledOnce();
  expect(tryNeuralLine(lead, delivery)).toBeUndefined();
  await vi.advanceTimersByTimeAsync(1);
  expect(playSamples).not.toHaveBeenCalled();
  expect(tryNeuralLine({ ...lead, role: "analyst" }, delivery)).toBeUndefined();
  expect(tryNeuralLine({ ...lead, pa: true }, delivery)).toBeUndefined();
  expect(tryNeuralLine({ ...lead, energy: "excited" }, delivery)).toBeUndefined();
  expect(tryNeuralLine(lead, delivery)).toBeTypeOf("function");
  expect(playSamples).toHaveBeenCalledExactlyOnceWith(wave, delivery);
  uninstall();
  expect(tryNeuralLine(lead, delivery)).toBeUndefined();
});

it("gives the dynamic matchup the full Classic pitch when the recorded count can cover the lead", async () => {
  const render = vi.fn(async (_request: NeuralRequest) => wave);
  uninstall = installNeuralRenderer(render);
  const channel = { voice: "", level: 1 };
  const mix = { lead: channel, analyst: channel };
  const plan = {
    call: "Ball one. One and oh.",
    analysis: "Victor Cruz faces the catcher, Jon Hayes, number sixteen.",
    delayMs: 630,
    energy: "calm",
    recordings: { call: "ball10" },
  } as const;
  prepareNeuralExchange(plan, mix);
  expect(render.mock.calls.map(([request]) => request.role)).toEqual(["analyst"]);
  await vi.advanceTimersByTimeAsync(1);
  prepareNeuralExchange({ ...plan, delayMs: 2100 }, mix);
  expect(render.mock.calls.map(([request]) => request.role)).toEqual(["analyst", "lead"]);
});

it("prepares an uncovered matchup before a count with a matching studio take", () => {
  const render = vi.fn(async (_request: NeuralRequest) => wave);
  uninstall = installNeuralRenderer(render);
  const channel = { voice: "", level: 1 };
  prepareNeuralExchange(
    {
      call: "Called strike one. Oh and one.",
      analysis: "Andre Bennett is one for four today.",
      delayMs: 1800,
      energy: "calm",
      recordings: { call: "strike01" },
    },
    { lead: channel, analyst: channel },
  );
  expect(render.mock.calls.map(([request]) => request.role)).toEqual(["analyst", "lead"]);
});

it("aborts work on skip or timeout and ignores a late completion after renderer replacement", async () => {
  const result = Promise.withResolvers<NeuralAudio>();
  const render = vi.fn((_request: NeuralRequest) => result.promise);
  uninstall = installNeuralRenderer(render);
  const cancel = prepareNeuralLine(lead);
  const first = render.mock.calls[0][0];
  cancel();
  expect(first.signal.aborted).toBe(true);
  prepareNeuralLine(lead);
  await vi.advanceTimersByTimeAsync(8500);
  expect(render.mock.calls[1][0].signal.aborted).toBe(true);
  prepareNeuralLine(lead);
  const old = uninstall;
  const next = vi.fn(async () => wave);
  uninstall = installNeuralRenderer(next);
  old();
  result.resolve(wave);
  await vi.advanceTimersByTimeAsync(1);
  expect(tryNeuralLine(lead, delivery)).toBeUndefined();
  prepareNeuralLine(lead);
  expect(next).toHaveBeenCalledOnce();
});

it.each(["analyst", "lead"] as const)(
  "uses the worker for the %s's score after a directed call",
  (role) => {
    const render = vi.fn(async (_request: NeuralRequest) => wave);
    uninstall = installNeuralRenderer(render);
    const detail = "Riverside wins, three to two.";
    const channel = { voice: "", level: 1 };
    prepareNeuralExchange(
      {
        call: "Alvarez singles. Riverside wins!",
        analysis: "A two-out hit.",
        recordings: { call: "walkOff", detail },
        energy: "excited",
        delayMs: 1400,
      },
      { lead: channel, analyst: { ...channel, level: Number(role === "analyst") } },
    );
    expect(render).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ role, text: detail }));
  },
);

it.each(["analyst", "lead"] as const)(
  "prepares only the %s's final score when the last out has a studio take",
  (role) => {
    const render = vi.fn(async (_request: NeuralRequest) => wave);
    uninstall = installNeuralRenderer(render);
    const channel = { voice: "", level: 1 };
    const detail = "On the ground, and Lance Kim is out. A win for Lakewood, two to one!";
    prepareNeuralExchange(
      {
        call: detail,
        recordings: { call: "finalOut", detail },
        delayMs: 700,
        energy: "excited",
      },
      { lead: channel, analyst: { ...channel, level: Number(role === "analyst") } },
    );
    expect(render).toHaveBeenCalledExactlyOnceWith(expect.objectContaining({ role, text: detail }));
  },
);

it("uses the one-run recording to prepare the score without queuing a second lead", () => {
  const render = vi.fn(async (_request: NeuralRequest) => wave);
  uninstall = installNeuralRenderer(render);
  const channel = { voice: "", level: 1 };
  const detail = "Joel Moreno makes it two to nothing, Lakewood.";
  prepareNeuralExchange(
    {
      call: "Joel Moreno singles! Lakewood, two to nothing.",
      recordings: { call: "runSingle", detail },
      energy: "excited",
      delayMs: 700,
    },
    { lead: channel, analyst: channel },
  );
  expect(render).toHaveBeenCalledExactlyOnceWith(
    expect.objectContaining({ role: "analyst", text: detail }),
  );
});

it("prepares the full call while the bank is unavailable and skips recorded reactions", async () => {
  const render = vi.fn(async (_request: NeuralRequest) => wave);
  uninstall = installNeuralRenderer(render);
  const channel = { voice: "", level: 1 };
  const plan = {
    call: "A grand slam for Lane!",
    analysis: "Oh, my!",
    recordings: { call: "grandSlam", analysis: "disbelief" },
    energy: "excited",
    delayMs: 1200,
  } as const;
  const channels = { lead: channel, analyst: channel };
  prepareNeuralExchange(plan, channels);
  expect(render).not.toHaveBeenCalled();
  vi.mocked(getBoothStatus).mockReturnValueOnce("local");
  prepareNeuralExchange(plan, channels);
  expect(render.mock.calls.map(([request]) => request.text)).toEqual([plan.call, plan.analysis]);
  await vi.advanceTimersByTimeAsync(1);
});

it("does not keep unbounded game history or invalid, silent or overlong audio", async () => {
  const render = vi.fn(async () => wave);
  uninstall = installNeuralRenderer(render);
  for (const text of [lead.text, ...Array.from({ length: 10 }, (_, i) => `Strike ${i}`)]) {
    prepareNeuralLine({ ...lead, text });
    await vi.advanceTimersByTimeAsync(1);
  }
  expect(tryNeuralLine(lead, delivery)).toBeUndefined();
  for (const bad of [
    { ...wave, sampleRate: 0 },
    { ...wave, samples: new Float32Array(24000) },
    { ...wave, samples: new Float32Array(200000).fill(0.1) },
    { ...wave, samples: new Float32Array(18000).fill(NaN) },
    { ...wave, samples: new Float32Array(18000).fill(Infinity) },
  ]) {
    render.mockResolvedValueOnce(bad);
    prepareNeuralLine(lead);
    await vi.advanceTimersByTimeAsync(1);
    expect(tryNeuralLine(lead, delivery)).toBeUndefined();
  }
  render.mockRejectedValueOnce(new Error("unsupported"));
  prepareNeuralLine(lead);
  await vi.advanceTimersByTimeAsync(1);
  expect(tryNeuralLine(lead, delivery)).toBeUndefined();
  expect(vi.getTimerCount()).toBe(0);
});
