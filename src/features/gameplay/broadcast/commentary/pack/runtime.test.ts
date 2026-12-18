import { zipSync } from "fflate";
import { expect, it, vi } from "vitest";

import type { SpeechFiles } from "./manifest";
import { prepareSpeech } from "./runtime";

const run = vi.fn();
vi.mock("onnxruntime-web/wasm", () => ({
  env: { wasm: {} },
  InferenceSession: { create: vi.fn(async () => ({ run })) },
  Tensor: class {
    constructor(
      public type: string,
      public data: Float32Array,
      public dims: number[],
    ) {}
  },
}));
vi.mock("misaki-js", () => ({
  createEnglishG2P:
    ({
      json,
      binary,
    }: {
      json: (name: string) => Promise<unknown>;
      binary: (name: string) => Promise<ArrayBuffer>;
    }) =>
    async () => {
      await json("tagger.json");
      await binary("bart-us.bin");
      return () => "kˈWnt";
    },
}));

const row = new Float32Array(400 * 256 + 32);
row[32 + 5 * 256] = 0.3;
const files = {
  model: new ArrayBuffer(10),
  wasm: new ArrayBuffer(2),
  voices: zipSync({ "expr-voice-3-m.npy": new Uint8Array(row.buffer) }).buffer,
  "tagger.json": new TextEncoder().encode("{}").buffer,
  "bart-us.bin": new ArrayBuffer(8),
} as SpeechFiles;

it("maps the text-length style row to the WAV model and drops bad results", async () => {
  const render = await prepareSpeech(files);
  const line = { text: "Hello", role: "lead", energy: "normal" } as const;
  run.mockResolvedValueOnce({ waveform: { data: new Float32Array(15000).fill(0.1) } });
  expect((await render(line)).length).toBe(10000);
  const { style, input_ids, speed } = run.mock.calls[0][0];
  expect(style.data[0]).toBeCloseTo(0.3);
  expect(style.dims).toEqual([1, 256]);
  expect(input_ids.type).toBe("int64");
  expect(speed.dims).toEqual([1]);
  run.mockResolvedValueOnce({ waveform: { data: undefined } });
  await expect(render(line)).rejects.toThrow();
  await expect(render({ ...line, role: "analyst" })).rejects.toThrow();
});
