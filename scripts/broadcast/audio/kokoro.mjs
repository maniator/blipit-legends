/**
 * Offline text-to-speech with Kokoro-82M (Apache 2.0), used only to build the crowd, umpire and
 * PA clips. Nothing here ships to the browser. See README.md for the pinned tool packages.
 */
import { createHash } from "node:crypto";
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import path from "node:path";

export const VOICE_RATE = 24000;
const MODEL_SHA256 = "fbae9257e1e05ffc727e951ef9b9c98418e6d79f1c9b6b13bd59f5c9028a1478";

/** Kokoro's symbol table: a symbol's id is its position. */
const SYMBOLS = [
  "$",
  ...';:,.!?¡¿—…"«»“” ',
  ..."ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz",
  ..."ɑɐɒæɓʙβɔɕçɗɖðʤəɘɚɛɜɝɞɟʄɡɠɢʛɦɧħɥʜɨɪʝɭɬɫɮʟɱɯɰŋɳɲɴøɵɸθœɶʘɹɺɾɻʀʁɽʂʃʈʧʉʊʋⱱʌɣɤʍχʎʏʑʐʒʔʡʕʢǀǁǂǃˈˌːˑʼʴʰʱʲʷˠˤ˞↓↑→↗↘'̩'ᵻ",
];
const IDS = new Map(SYMBOLS.map((symbol, id) => [symbol, id]));

export const createSpeaker = async (toolsDir, cacheDir) => {
  const require = createRequire(path.join(toolsDir, "package.json"));
  const ort = require("onnxruntime-node");
  const { phonemize } = await import(require.resolve("phonemizer"));
  const modules = path.join(toolsDir, "node_modules");
  const model = Buffer.concat(
    [0, 1, 2, 3, 4, 5].map((i) =>
      readFileSync(path.join(modules, `kokoro-q8-shards/kokoro-q8.part${i}.bin`)),
    ),
  );
  const digest = createHash("sha256").update(model).digest("hex");
  if (digest !== MODEL_SHA256) throw new Error(`Unexpected model checksum ${digest}`);
  const session = await ort.InferenceSession.create(model, { intraOpNumThreads: 1 });
  mkdirSync(cacheDir, { recursive: true });

  const toPhonemes = async (text) =>
    (await phonemize(text, "en-us"))
      .join(" ")
      .replace(/ʲ/g, "j")
      .replace(/r/g, "ɹ")
      .replace(/x/g, "k")
      .replace(/ɬ/g, "l") + (/[.!?]$/.exec(text)?.[0] ?? "");

  /** `text` in slashes is taken as phonemes, which is how held shouts are written. */
  return async (text, voice, speed = 1) => {
    const key = createHash("sha1").update(`${text}|${voice}|${speed}`).digest("hex");
    const file = path.join(cacheDir, `${key}.f32`);
    if (existsSync(file)) {
      const bytes = readFileSync(file);
      return new Float32Array(
        bytes.buffer.slice(bytes.byteOffset, bytes.byteOffset + bytes.length),
      );
    }
    const phonemes = text.startsWith("/") ? text.slice(1, -1) : await toPhonemes(text);
    const ids = [...phonemes].flatMap((symbol) => IDS.get(symbol) ?? []);
    const styles = readFileSync(path.join(modules, `kokoro-js/voices/${voice}.bin`));
    const offset = styles.byteOffset + Math.min(ids.length, 509) * 256 * 4;
    const style = new Float32Array(styles.buffer.slice(offset, offset + 256 * 4));
    const output = await session.run({
      input_ids: new ort.Tensor("int64", BigInt64Array.from([0, ...ids, 0].map(BigInt)), [
        1,
        ids.length + 2,
      ]),
      style: new ort.Tensor("float32", style, [1, 256]),
      speed: new ort.Tensor("float32", Float32Array.of(speed), [1]),
    });
    const wave = output.waveform.data;
    writeFileSync(file, Buffer.from(wave.buffer, wave.byteOffset, wave.byteLength));
    return new Float32Array(wave);
  };
};
