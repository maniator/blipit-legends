import type { Announcer, Energy } from "@feat/broadcast/booth/types";

/** Pure pieces of the Kokoro-82M pipeline, shared by the worker and the sample renderer. */

export const SAMPLE_RATE = 24000;
const STYLE_SIZE = 256;
const STYLE_ROWS = 510;

/** Kokoro's published token table (Apache-2.0), limited to symbols English uses. */
const VOCAB: Readonly<Record<string, number>> = Object.fromEntries(
  (
    ";1 :2 ,3 .4 !5 ?6 —9 …10 A24 I25 O31 Q33 S35 T36 W39 Y41 ᵊ42 a43 b44 c45 d46 e47 f48 h50 " +
    "i51 j52 k53 l54 m55 n56 o57 p58 q59 r60 s61 t62 u63 v64 w65 x66 y67 z68 ɑ69 ɐ70 ɒ71 æ72 " +
    "ɔ76 ð81 ʤ82 ə83 ɚ85 ɛ86 ɜ87 ɡ92 ɪ102 ŋ112 θ119 ɹ123 ɾ125 ʃ131 ʧ133 ʊ135 ʌ138 ʒ147 ʔ148 " +
    "ˈ156 ˌ157 ː158 ᵻ177"
  )
    .split(" ")
    .map((entry) => [entry[0], Number(entry.slice(1))]),
);

/** Token ids with the padding the model expects. Unknown symbols are silent. */
export const tokenize = (phonemes: string): number[] => {
  const ids = [...phonemes].flatMap((c) => (c === " " ? [16] : (VOCAB[c] ?? [])));
  return [0, ...ids.slice(0, STYLE_ROWS - 2), 0];
};

export type VoiceName = "am_fenrir" | "am_michael" | "af_heart";
export const VOICE_NAMES: readonly VoiceName[] = ["am_fenrir", "am_michael", "af_heart"];
export type VoiceBank = Record<VoiceName, Float32Array>;

interface Delivery {
  speed: number;
  /** Share of the livelier voice in Walt's blend: more range as the moment grows. */
  lift: number;
  /** Target loudness, dBFS RMS. */
  level: number;
}

const DELIVERY: Record<Energy, Delivery> = {
  calm: { speed: 1.0, lift: 0.4, level: -21 },
  engaged: { speed: 1.04, lift: 0.5, level: -20 },
  excited: { speed: 1.1, lift: 0.65, level: -18.5 },
  electric: { speed: 1.12, lift: 0.8, level: -17 },
};

export const deliveryFor = (energy: Energy): Delivery => DELIVERY[energy];

/** Style vector for a line: Walt is an original blend of two voices, Josie a single one. */
export const styleFor = (
  voices: VoiceBank,
  speaker: Announcer,
  energy: Energy,
  tokenCount: number,
): Float32Array => {
  const row = Math.min(Math.max(tokenCount - 2, 0), STYLE_ROWS - 1) * STYLE_SIZE;
  if (speaker === "color") return voices.af_heart.slice(row, row + STYLE_SIZE);
  const { lift } = DELIVERY[energy];
  const bright = voices.am_fenrir.subarray(row, row + STYLE_SIZE);
  const warm = voices.am_michael.subarray(row, row + STYLE_SIZE);
  return bright.map((v, i) => v * lift + warm[i] * (1 - lift));
};

/** Trims dead air and brings every line to a consistent loudness without clipping. */
export const finish = (samples: Float32Array, energy: Energy): Float32Array => {
  const threshold = 0.008;
  let start = 0;
  let end = samples.length;
  while (start < end && Math.abs(samples[start]) < threshold) start++;
  while (end > start && Math.abs(samples[end - 1]) < threshold) end--;
  const pad = Math.round(SAMPLE_RATE * 0.04);
  const from = Math.max(0, start - pad);
  const to = Math.min(samples.length, end + pad * 2);
  const out = samples.slice(from, to);
  if (out.length === 0) return out;

  let sum = 0;
  let loud = 0;
  let peak = 0;
  for (const s of out) {
    peak = Math.max(peak, Math.abs(s));
    if (Math.abs(s) > threshold) {
      sum += s * s;
      loud++;
    }
  }
  if (loud === 0) return out;
  const target = 10 ** (DELIVERY[energy].level / 20);
  const gain = Math.min(target / Math.sqrt(sum / loud), 0.89 / peak);
  const fade = Math.min(pad, out.length >> 1);
  for (let i = 0; i < out.length; i++) {
    out[i] *= gain * Math.min(1, i / fade, (out.length - 1 - i) / fade);
  }
  return out;
};
