/**
 * Text to Kokoro phonemes. eSpeak NG supplies the raw pronunciation; Kokoro was trained on the
 * Misaki alphabet, so its symbols are translated, and baseball and roster words that eSpeak
 * gets wrong are pinned by hand.
 */
export type RawPhonemizer = (text: string) => Promise<string>;

/** Kokoro phonemes for words eSpeak says wrong. Checked against every generated roster name. */
const PINNED: Readonly<Record<string, string>> = {
  Xiong: "ʃˈɔŋ",
  Nguyen: "wˈɪn",
  Jose: "hOzˈA",
  Javier: "hˌɑviˈɛɹ",
  Luis: "luˈis",
  Roberto: "ɹəbˈɛɹtO",
  Alejandro: "ˌɑləhˈɑndɹO",
  Andres: "ɑndɹˈAs",
  Cesar: "sˈAzɑɹ",
  Esteban: "ˈɛstəbˌɑn",
  Gerardo: "həɹˈɑɹdO",
  Jaime: "hˈImA",
  Jerome: "ʤəɹˈOm",
  Julio: "hˈuliO",
  Malik: "məlˈik",
  Yogi: "jˈOɡi",
  Nolan: "nˈOlən",
  Vega: "vˈAɡə",
  Perez: "pəɹˈɛz",
  Tucson: "tˈusˌɑn",
  Wichita: "wˈɪʧətˌɔ",
};

const TO_KOKORO: ReadonlyArray<readonly [RegExp, string]> = [
  [/ʔˌ?n̩/g, "tᵊn"],
  [/ʔ/g, "t"],
  [/dʒ/g, "ʤ"],
  [/tʃ/g, "ʧ"],
  [/eɪ/g, "A"],
  [/aɪ/g, "I"],
  [/aʊ/g, "W"],
  [/ɔɪ/g, "Y"],
  [/oʊ/g, "O"],
  [/əl/g, "ᵊl"],
  [/ɜːɹ|ɜːr|ɜː/g, "ɜɹ"],
  [/ɚ/g, "əɹ"],
  [/ɐ/g, "ə"],
  [/ɾ/g, "T"],
  [/r/g, "ɹ"],
  [/x|ç/g, "k"],
  [/ɬ/g, "l"],
  [/ɪə/g, "iə"],
  [/[ʲː\u0303\u0329]/g, ""],
  [/o/g, "ɔ"],
];

const PUNCTUATION = /(\s*[;:,.!?—…"()]+\s*)+/g;

export const toKokoroSymbols = (raw: string): string =>
  TO_KOKORO.reduce((text, [from, to]) => text.replace(from, to), raw);

/**
 * Phonemizes clause by clause, because eSpeak drops the punctuation that carries the cadence.
 * `pinned` adds pronunciations for custom player or team names.
 */
export const phonemize = async (
  text: string,
  raw: RawPhonemizer,
  pinned: Readonly<Record<string, string>> = {},
): Promise<string> => {
  const known: Record<string, string> = { ...PINNED, ...pinned };
  const words = Object.keys(known)
    .sort((a, b) => b.length - a.length)
    .map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, "\\$&"));
  const names = new RegExp(`\\b(${words.join("|")})\\b`);

  const clause = async (part: string): Promise<string> => {
    const spoken: string[] = [];
    for (const piece of part.split(names)) {
      if (!piece.trim()) continue;
      spoken.push(
        Object.hasOwn(known, piece)
          ? known[piece]
          : toKokoroSymbols((await raw(piece.trim())).trim()),
      );
    }
    return spoken.join(" ");
  };

  const pieces: string[] = [];
  let index = 0;
  for (const match of text.matchAll(PUNCTUATION)) {
    pieces.push(await clause(text.slice(index, match.index)), match[0]);
    index = match.index + match[0].length;
  }
  pieces.push(await clause(text.slice(index)));
  return pieces.join("").trim();
};
