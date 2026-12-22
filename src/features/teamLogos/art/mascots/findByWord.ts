/** The word as typed, then what it may be the plural of. */
const singularForms = (word: string): string[] => [
  word,
  word.replace(/ies$/, "y"),
  word.replace(/ves$/, "f"),
  word.replace(/es$/, ""),
  word.replace(/s$/, ""),
];

type Finder<Entry> = (words: readonly string[]) => Entry | undefined;

/** Finds the entry for a name. The last word counts most: "Bear Hawks" are hawks. */
export const createFinder = <Entry extends { words: readonly string[] }>(
  entries: readonly Entry[],
): Finder<Entry> => {
  const byWord = new Map(entries.flatMap((entry) => entry.words.map((word) => [word, entry])));
  return (words) => {
    for (const word of [...words].reverse()) {
      const known = singularForms(word).find((form) => byWord.has(form));
      if (known !== undefined) return byWord.get(known);
    }
    return undefined;
  };
};
