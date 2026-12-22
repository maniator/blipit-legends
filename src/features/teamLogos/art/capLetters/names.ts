import type { WordEntry } from "./objectWords";
import { WORD_ENTRIES } from "./objectWords";

export interface NamedObject extends WordEntry {
  word: string;
}

const LETTERS_WITHOUT_ACCENT_FORM: readonly (readonly [RegExp, string])[] = [
  [/ß/g, "ss"],
  [/[Øø]/g, "o"],
  [/[Łł]/g, "l"],
  [/[Ææ]/g, "ae"],
];

export const withoutAccents = (text: string): string =>
  LETTERS_WITHOUT_ACCENT_FORM.reduce(
    (plain, [letter, replacement]) => plain.replace(letter, replacement),
    text.normalize("NFD").replace(/[\u0300-\u036f]/g, ""),
  );

const singular = (word: string): string =>
  word
    .replace(/ies$/, "y")
    .replace(/wolves$/, "wolf")
    .replace(/oes$/, "o")
    .replace(/xes$/, "x")
    .replace(/men$/, "man")
    .replace(/([^s])s$/, "$1");

/** Longer words that end in one of these are a kind of it, such as "sunfish" or "blackberry". */
const FAMILY_ENDINGS = ["berry", "fish", "bird", "cat", "bear", "hawk", "wolf", "horse"];

const entryFor = (word: string): WordEntry | undefined => {
  const exact = WORD_ENTRIES.get(word);
  if (exact) return exact;
  const family = FAMILY_ENDINGS.find((ending) => word.endsWith(ending));
  return family ? WORD_ENTRIES.get(family) : undefined;
};

/** The last word that names something we can draw, since "Red Foxes" are foxes. */
export const findNamedObject = (text: string): NamedObject | undefined => {
  const words = withoutAccents(text)
    .toLowerCase()
    .split(/[^a-z]+/)
    .filter(Boolean)
    .reverse();
  for (const typed of words) {
    for (const word of [typed, singular(typed), typed.replace(/es$/, "")]) {
      const entry = entryFor(word);
      if (entry) return { word, ...entry };
    }
  }
  return undefined;
};

/** The first letter or digit, or nothing for names like "!!!". */
export const initialOf = (text: string): string | undefined =>
  withoutAccents(text)
    .toUpperCase()
    .match(/[A-Z0-9]/)?.[0];
