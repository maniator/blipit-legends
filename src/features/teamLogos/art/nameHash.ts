/**
 * A number from 0 up to 1 for a text (FNV-1a, then mixed). Logos get their variety from it, never
 * from the game's random numbers. Changing it changes the logos of existing teams.
 */
export const nameHash = (text: string): number => {
  let h = 0x811c9dc5;
  for (const char of text) h = Math.imul(h ^ char.charCodeAt(0), 0x01000193);
  h ^= h >>> 15;
  h = Math.imul(h, 0x2c1b3c6d);
  h ^= h >>> 12;
  h = Math.imul(h, 0x297a2d39);
  return ((h ^ (h >>> 15)) >>> 0) / 4294967296;
};
