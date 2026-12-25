/** How many saves are kept. Creating one more deletes the save played longest ago. */
export const MAX_SAVES = 3;

/** Returns the save that creating a new one would delete, or null while there is room. */
export const saveToReplace = <T extends { updatedAt: number }>(saves: readonly T[]): T | null =>
  saves.length < MAX_SAVES
    ? null
    : saves.reduce((oldest, save) => (save.updatedAt < oldest.updatedAt ? save : oldest));

/**
 * How many saves have to go before a new one deletes none. It is more than one for somebody who
 * loaded saves from files, back when the game could: those were kept beyond the limit.
 */
export const savesToDelete = (saves: readonly unknown[]): number =>
  Math.max(0, saves.length - MAX_SAVES + 1);

export const lastPlayedFirst = <T extends { updatedAt: number }>(saves: readonly T[]): T[] =>
  [...saves].sort((a, b) => b.updatedAt - a.updatedAt);
