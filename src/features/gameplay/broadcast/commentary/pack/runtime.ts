import { unzipSync } from "fflate";
import { createEnglishG2P } from "misaki-js";
import { env, InferenceSession, Tensor } from "onnxruntime-web/wasm";

import { encodePhones, englishText, styles, trimTake, voiceFor } from "./delivery";
import type { SpeechFiles } from "./manifest";
import type { Line } from "./protocol";

/** Kitten's pinned voices.npz contains float32 NumPy matrices with
 * 128-byte headers, 400 rows (source length) and 256 style coordinates. */
function loadStyles(data: ArrayBuffer) {
  const selected = new Set(Object.values(styles));
  const matrices = unzipSync(new Uint8Array(data), { filter: (file) => selected.has(file.name) });
  return (name: string, length: number) => {
    const bytes = matrices[name];
    if (!bytes || bytes.byteLength !== 128 + 400 * 1024) throw new Error("Invalid voice data");
    const position = 128 + Math.min(length, 399) * 1024;
    return new Float32Array(bytes.slice(position, position + 1024).buffer);
  };
}

export async function prepareSpeech(files: SpeechFiles) {
  const data: Record<string, ArrayBuffer> = files;
  const phonemize = await createEnglishG2P({
    json: async (name) => JSON.parse(new TextDecoder().decode(data[name])),
    binary: async (name) => data[name],
  })("us");
  const style = loadStyles(files.voices);
  // Remain on this single worker. Never create a proxy worker, load a CDN
  // fallback, require cross-origin isolation or compete for the game's GPU.
  env.wasm.numThreads = 1;
  env.wasm.proxy = false;
  env.wasm.wasmBinary = new Uint8Array(files.wasm);
  const session = await InferenceSession.create(new Uint8Array(files.model), {
    executionProviders: ["wasm"],
  });
  env.wasm.wasmBinary = undefined;
  return async (line: Line) => {
    const text = englishText(line.text);
    const ids = encodePhones(phonemize(text));
    const voice = voiceFor(line);
    const { waveform } = await session.run({
      input_ids: new Tensor("int64", ids, [1, ids.length]),
      style: new Tensor("float32", style(voice.key, text.length), [1, 256]),
      speed: new Tensor("float32", [voice.speed], [1]),
    });
    if (!(waveform.data instanceof Float32Array)) throw new Error("Unsupported audio format");
    return trimTake(waveform.data);
  };
}
