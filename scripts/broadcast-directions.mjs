// Spoken copy is in the commentary module. These hand-written US phonemes
// cue the vowels to lean on. Each ^ adds one duration tick before Kitten's
// acoustic model. Numbers are semitones across the voiced part of the line.
import {
  encodePhones,
  voiceFor,
} from "../src/features/gameplay/broadcast/commentary/pack/delivery.ts";
import {
  localFlightText,
  performanceText,
} from "../src/features/gameplay/broadcast/commentary/performance.ts";

const score = {
  caughtBig: ["hi ɡˈɑ^^t hɪm lˈʊ^kɪŋ!", [2, 4, 8, 6, 4, 3, 8, 6, 2, -1]],
  swingingBig: ["hi stɹˈʌ^^k ɪm ˈa^^ʊ^t!", [1, 3, 8, 6, 4, 4, 8.5, 6, 1]],
  deepFlight: ["hˌɪt hˈa^^ɪ ænd dˈi^^^p!", [1, 4, 6, 5, 3, 3, 6, 9, 10, 9]],
  deepLeft: ["dˈi^^p tə lˈɛ^^ft!", [2, 6, 5, 2, 1, 3, 5, 8, 7]],
  deepRight: ["dˈi^^p tə ɹˈa^^ɪt!", [2, 6, 5, 2, 1, 3, 5, 8, 7]],
  deepCenter: ["dˈi^^p tə sˈɛ^^ntɚ!", [2, 5, 5, 3, 2, 3, 5, 8, 7, 6]],
  // Build toward the plate, saving the full accent for the outcome.
  through: ["θɹˈu^^ ði ˈɪnfˌi^^^ld!", [1, 4, 7, 6, 3, 3, 4, 7, 8, 8, 9, 8, 6]],
  comingHome: ["hiz kˈʌ^^mɪŋ hˈo^^^^ʊm!", [3, 4, 7, 8, 6, 4, 3, 5, 8, 10, 10, 9, 8, 7]],
  tagUp: ["tˈæ^ɡɪŋ fɹəm θˈɜɹ^^d!", [2, 6, 8, 7, 5, 4, 3, 4, 6, 9, 9, 8, 6]],
  gone: ["ɡˈɔ^^n!", [4, 8, 10.5, 11, 10, 10.5, 10, 8, 4, 0]],
  bigHomer: ["ðˈæt bˈɔ^l ɪz ɡˈɔ^^^^^^n!", [2, 3, 5, 4, 3, 6, 9, 11, 10, 9, 6, 1]],
  grandSlam: ["ə ɡɹˈæ^^nd slˈæ^^^m!", [3, 6, 9, 9, 6, 4, 8, 11, 12, 11, 8, 4, 0]],
  walkOff: ["ðeɪ wˈɪ^^^^n ˌɪt!", [4, 6, 9, 11, 11, 9, 8, 7, 2, 0]],
  greatCatch: ["wˈʌ^t ə kˈæ^^^^tʃ!", [5, 9, 6, 4, 4, 8, 10, 9, 6, 1]],
  tieGame: ["wɪɹ tˈa^^^^ɪ^d!", [2, 3, 4, 8, 10, 9, 7, 4, 0]],
  leadChange: ["ðeɪ tˈe^ɪk ðə lˈi^^^^d!", [1, 3, 7, 5, 3, 4, 9, 9, 6, 3, 0]],
  justShort: ["ˈO dʒˌʌst ʃˈɔ^^ɹt.", [3, 1, -1, -3, -2, 0, 0, -1, -3, -4]],
  stealSafe: ["hiz sˈe^^^ɪf!", [2, 4, 5, 4, 6, 10, 10, 8, 5, 0]],
  caughtStealing: ["ðeɪ ɡˈɑ^^^t hɪm!", [2, 4, 5, 4, 7, 10, 8, 4, 1, -1]],
  disbelief: ["ˈO^^ mˈa^^^ɪ!", [2, 5, 4, 2, 1, 3, 6, 6, 3, 0, -2]],
  disappointment: ["ˈo^^ʊ, sˈo^ʊ klˈo^^ʊs.", [2, 0, -2, -3, -1, 1, 0, -1, -3, -4]],
};

// Stronger attacks and longer holds for the punch lines.
const accents = new Set([
  "caughtBig",
  "swingingBig",
  "deepFlight",
  "through",
  "grandSlam",
  "greatCatch",
  "disbelief",
]);

const output = {};
for (const [key, text] of Object.entries({ ...performanceText, ...localFlightText })) {
  // This one uses two separately rendered sentences with a beat between them.
  if (key === "walkOffHomer") continue;
  const [phonemes, contour] = score[key];
  const ids = Array.from(encodePhones(phonemes.replaceAll("^", "")), Number);
  const holds = ids.map(() => 0);
  for (const match of phonemes.matchAll(/\^+/g)) {
    const pre = phonemes.slice(0, match.index).replaceAll("^", "");
    holds[encodePhones(pre).length - 3] = match[0].length;
  }
  const role = ["disbelief", "disappointment"].includes(key) ? "analyst" : "lead";
  const energy = contour.at(-1) < -2 ? "calm" : "excited";
  const [lift, energyGain, hold] = accents.has(key) ? [1.17, 1.5, 1.55] : [1, 1.15, 1];
  for (const pair of ["classic", "alternate"]) {
    const { key: style, speed } = voiceFor({ pair, role, energy });
    // The other three voices already start in a higher register.
    const lower = pair === "classic" && role === "lead";
    (output[pair] ??= {})[key] = {
      text,
      ids,
      holds,
      contour,
      style,
      speed,
      hold,
      energyGain,
      pitchGain: lower ? lift : lift * 0.65,
      sustainedHz: lower ? 151 : 207,
    };
  }
}
process.stdout.write(JSON.stringify(output));
