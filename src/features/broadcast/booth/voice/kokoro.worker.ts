import type { VoiceBank } from "./kokoro";
import { deliveryFor, finish, styleFor, tokenize } from "./kokoro";
import { VOICE_NAMES, voiceFile } from "./voiceNames";
import { phonemize } from "./phonemes";
import type { FromWorker, SpeechJob, ToWorker } from "./protocol";

/** Runs Kokoro-82M off the main thread. One line at a time; `synthPool` decides which. */

interface OrtTensor {
  data: Float32Array;
}
interface OrtSession {
  run(feeds: Record<string, unknown>): Promise<Record<string, OrtTensor>>;
}
interface OrtRuntime {
  env: { wasm: { numThreads: number; wasmPaths: { mjs: string; wasm: string } } };
  InferenceSession: { create(model: ArrayBuffer, options: object): Promise<OrtSession> };
  Tensor: new (type: string, data: ArrayLike<number> | BigInt64Array, dims: number[]) => unknown;
}
interface EspeakModule {
  phonemize(text: string, language: string): Promise<string[]>;
}

const post = (message: FromWorker, transfer: Transferable[] = []) =>
  (self as unknown as Worker).postMessage(message, transfer);

const importBlob = async <T>(blob: Blob): Promise<T> => {
  const url = URL.createObjectURL(new Blob([blob], { type: "text/javascript" }));
  try {
    return (await import(/* @vite-ignore */ url)) as T;
  } finally {
    URL.revokeObjectURL(url);
  }
};

let synthesize: ((job: SpeechJob) => Promise<Float32Array>) | null = null;

const start = async ({ files, threads }: Extract<ToWorker, { type: "init" }>): Promise<void> => {
  const [ort, espeak] = await Promise.all([
    importBlob<OrtRuntime>(files["ort.mjs"]),
    importBlob<EspeakModule>(files["phonemizer.js"]),
  ]);
  ort.env.wasm.numThreads = threads;
  ort.env.wasm.wasmPaths = {
    mjs: URL.createObjectURL(new Blob([files["ort-wasm.mjs"]], { type: "text/javascript" })),
    wasm: URL.createObjectURL(new Blob([files["ort-wasm.wasm"]], { type: "application/wasm" })),
  };
  const parts = Object.keys(files)
    .filter((name) => name.startsWith("model.part"))
    .sort()
    .map((name) => files[name]);
  const session = await ort.InferenceSession.create(await new Blob(parts).arrayBuffer(), {
    executionProviders: ["wasm"],
  });
  const voices = Object.fromEntries(
    await Promise.all(
      VOICE_NAMES.map(async (name) => [
        name,
        new Float32Array(await files[voiceFile(name)].arrayBuffer()),
      ]),
    ),
  ) as VoiceBank;
  const raw = async (text: string) => (await espeak.phonemize(text, "en-us")).join(" ");

  synthesize = async ({ text, speaker, energy }) => {
    const ids = tokenize(await phonemize(text, raw));
    const { waveform } = await session.run({
      input_ids: new ort.Tensor("int64", BigInt64Array.from(ids, BigInt), [1, ids.length]),
      style: new ort.Tensor("float32", styleFor(voices, speaker, energy, ids.length), [1, 256]),
      speed: new ort.Tensor("float32", [deliveryFor(energy).speed], [1]),
    });
    return finish(waveform.data, energy);
  };
};

const speak = async (job: SpeechJob): Promise<void> => {
  // A failed line is reported as a missing clip; the booth stays quiet for it.
  const samples = (await synthesize?.(job).catch(() => null)) ?? null;
  post({ type: "clip", samples }, samples ? [samples.buffer] : []);
};

self.onmessage = ({ data }: MessageEvent<ToWorker>) => {
  if (data.type === "speak") void speak(data.job);
  else {
    start(data).then(
      () => post({ type: "ready" }),
      (error: unknown) => post({ type: "failed", message: String(error) }),
    );
  }
};
