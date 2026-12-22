import { fnv1a } from "@blipit/league";

/** A repeatable 0–1 value for one trait of one person. Never touches the game PRNG. */
export const trait = (id: string, name: string): number => {
  // FNV barely mixes its last characters, so hash twice before using the top bits.
  const mixed = fnv1a(`${fnv1a(`${name}|${id}`)}#${name}`);
  return parseInt(mixed, 16) / 0x1_0000_0000;
};
