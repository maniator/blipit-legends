// Only exact player/team display names are eligible. Never replace arbitrary
// words inside a call, where a surname like "Ball" might alter a baseball term.
export const cleanName = (text: string) => text.normalize("NFC").replace(/\s+/g, " ").trim();
export const validName = (text: string) =>
  Boolean(text && text.length <= 72 && !/[<>\t\n\r]/.test(text));

/** A local scalar preference, independent of team data, logs and save files. */
export function parsePronunciations(value: unknown) {
  const pronunciations = new Map<string, string>();
  if (typeof value === "string") {
    for (const row of value.split("\n")) {
      const [name, reading, extra] = row.split("\t");
      if (extra === undefined && validName(name) && validName(reading))
        pronunciations.set(cleanName(name), cleanName(reading));
    }
  }
  return pronunciations;
}

export function updatePronunciation(value: unknown, [name, reading]: readonly [string, string]) {
  const entries = parsePronunciations(value);
  const key = cleanName(name);
  const pronunciation = cleanName(reading);
  if (!pronunciation) entries.delete(key);
  else if (validName(key) && validName(pronunciation)) entries.set(key, pronunciation);
  return Array.from(entries, (pair) => pair.join("\t")).join("\n");
}

/** Spell adjacent initials separately, then expand generational suffixes.
 * Keep accents, hyphens and apostrophes unless the player supplied a reading. */
export function spokenName(name: string, pronunciations?: ReadonlyMap<string, string>) {
  const label = cleanName(name);
  return (
    pronunciations?.get(label) ??
    label
      .replace(/^(?:[A-Z]\.\s*){2,}(?=\S)/, (initials) => initials.replace(/\.\s*/g, " "))
      .replace(/,?\s+Jr\.?$/i, " Junior")
      .replace(/,?\s+Sr\.?$/i, " Senior")
      .replace(/,?\s+II$/, " the Second")
      .replace(/,?\s+III$/, " the Third")
      .replace(/,?\s+IV$/, " the Fourth")
  );
}
