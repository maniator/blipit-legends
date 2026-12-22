import { fnv1a } from "@storage/hash";

/** Set to "1" in this browser to play exhibition games on the new engine. For tests and previews. */
export const NEW_ENGINE_KEY = "_newEngine";

export const isNewEngineOn = (): boolean => {
  try {
    return localStorage.getItem(NEW_ENGINE_KEY) === "1";
  } catch {
    return false;
  }
};

/**
 * Turns the seed a person typed into one the generator can read. A seed the app made itself, up
 * to 32 bits in base 36, stays as it is. Any other text counts in full, so that "review-1" and
 * "review-2" are different games.
 */
export const readableSeed = (text: string): string => {
  const seed = text.trim().toLowerCase();
  if (seed === "") return seed;
  const plain = /^[0-9a-z]{1,7}$/.test(seed) && parseInt(seed, 36) < 2 ** 32;
  return plain ? seed : parseInt(fnv1a(seed), 16).toString(36);
};
