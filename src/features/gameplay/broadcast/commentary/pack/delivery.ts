import type { Line } from "./protocol";

// KittenTTS 0.8's ordered IPA vocabulary. Repeated quotation marks have
// distinct positions in the training vocabulary, even though the last wins.
// https://github.com/KittenML/KittenTTS/tree/main/kittenml/kittentts_legacy
const alphabet =
  '$;:,.!?¡¿—…"«»"" ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz' +
  "ɑɐɒæɓʙβɔɕçɗɖðʤəɘɚɛɜɝɞɟʄɡɠɢʛɦɧħɥʜɨɪʝɭɬɫɮʟɱɯɰŋɳɲɴøɵɸθœɶʘɹɺɾɻʀʁɽʂʃʈʧʉʊʋⱱʌɣɤʍχʎʏʑʐʒʔʡʕʢǀǁǂǃˈˌːˑʼʴʰʱʲʷˠˤ˞↓↑→↗↘'̩'ᵻ";
const ipa: Record<string, string> = {
  A: "eɪ",
  I: "aɪ",
  O: "oʊ",
  W: "aʊ",
  Y: "ɔɪ",
  T: "ɾ",
  ʤ: "dʒ",
  ʧ: "tʃ",
  ᵊ: "ə",
  ɜ: "ɜː",
  i: "iː",
  u: "uː",
};

/** Misaki emits compact vowel and affricate symbols. Kitten expects full
 * IPA with punctuation separated from words and fixed start/end tokens. */
export function encodePhones(phones: string) {
  const spoken = phones
    // The dictionary chooses the plural of "basis" for baseball bases.
    .replace(/(?<!\p{L})bˈAsiz(?!\p{L})/gu, "bˈAsɪz")
    // Keep Carl to one syllable instead of inserting a vowel before the r.
    .replace(/(?<!\p{L})kˈɑɹl(?!\p{L})/gu, "kˈɑːɹl")
    .replace(/[AIOWYTʤʧᵊɜiu]/gu, (c) => ipa[c])
    .replaceAll("ɜːɹ", "ɜː");
  const words = spoken.match(/[\p{L}\p{N}_]+|[^\p{L}\p{N}_\s]/gu);
  const ids = Array.from(words?.join(" ") ?? "", (c) => alphabet.lastIndexOf(c)).filter(
    (n) => n > 0,
  );
  if (!ids.length || ids.length > 250) throw new Error("Unsupported utterance length");
  return BigInt64Array.from([0, ...ids, 10, 0], BigInt);
}

/** Normalize common US dictionary misses only for synthesis, after the
 * game's exact-match pronunciation preferences have been substituted. */
export function englishText(text: string) {
  return text
    .normalize("NFC")
    .replace(/(?<!\p{L})José(?!\p{L})/giu, "Ho-zay")
    .replace(/(?<!\p{L})Jon(?!\p{L})/giu, "John")
    .replace(/(?<!\p{L})Ian(?!\p{L})/giu, "Eean")
    .replace(/(?<!\p{L})Cruz(?!\p{L})/giu, "Cruise")
    .replace(/(?<!\p{L})Torres(?!\p{L})/giu, "Torrez")
    .replace(/(?<!\p{L})Moreno(?!\p{L})/giu, "Morenno")
    .replace(/(?<!\p{L})Romero(?!\p{L})/giu, "Romairo")
    .replace(/(?<!\p{L})Dana(?!\p{L})/giu, "Dayna")
    .replaceAll("’", "'")
    .replaceAll("ñ", "ny")
    .replaceAll("Ñ", "Ny")
    .normalize("NFD")
    .replace(/\p{M}/gu, "");
}

export const styles = {
  lead: "expr-voice-3-m.npy",
  analyst: "expr-voice-3-f.npy",
  pa: "expr-voice-4-f.npy",
  alternateLead: "expr-voice-5-m.npy",
  alternateAnalyst: "expr-voice-2-f.npy",
};

export function voiceFor({ role, energy, pa, pair }: Omit<Line, "text">) {
  // Bruno, then Luna. Their stock 0.8 speed priors leave room for a
  // small push into a call and a more measured reply.
  if (pa) return { key: styles.pa, speed: 0.96 };
  if (pair === "alternate") {
    if (role === "analyst")
      return { key: styles.alternateAnalyst, speed: energy === "excited" ? 1.15 : 1.08 };
    return { key: styles.alternateLead, speed: { calm: 1.1, normal: 1.14, excited: 1.19 }[energy] };
  }
  if (role === "analyst") return { key: styles.analyst, speed: energy === "excited" ? 0.92 : 0.88 };
  return { key: styles.lead, speed: { calm: 0.91, normal: 0.94, excited: 1.0 }[energy] };
}

/** Remove the repeated generated inhale and quiet tail. Preserve a short
 * lead-in for unvoiced consonants and leave the final fade to the mixer. */
export function trimTake(raw: Float32Array) {
  const take = raw.subarray(0, -5000);
  const onset = take.findIndex((v) => Math.abs(v) > 0.032);
  if (onset < 0) throw new Error("Empty speech");
  const end = take.findLastIndex((v) => Math.abs(v) > 0.002);
  return take.slice(Math.max(0, onset - 2400), end + 1680);
}
