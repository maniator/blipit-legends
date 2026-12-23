export interface Fielder {
  playerId: string;
  name: string;
}

/**
 * Who made errors, as a newspaper prints it: "Carter 2, Henderson".
 *
 * @param errors The fielder of each error, in the order they were made.
 */
export const errorsLine = (errors: readonly Fielder[]): string => {
  // By player, as two of them can have the same name.
  const fielders = new Map<string, { name: string; count: number }>();
  for (const { playerId, name } of errors) {
    const key = playerId || name;
    fielders.set(key, { name, count: (fielders.get(key)?.count ?? 0) + 1 });
  }
  return [...fielders.values()]
    .map(({ name, count }) => (count > 1 ? `${name} ${count}` : name))
    .join(", ");
};
