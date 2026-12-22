import { fnv1a } from "@storage/hash";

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
