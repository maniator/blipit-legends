/**
 * Who made errors, as a newspaper prints it: "Carter 2, Henderson".
 *
 * @param names One name for each error, in the order they were made.
 */
export const errorsLine = (names: readonly string[]): string => {
  const counts = new Map<string, number>();
  for (const name of names) counts.set(name, (counts.get(name) ?? 0) + 1);
  return [...counts].map(([name, count]) => (count > 1 ? `${name} ${count}` : name)).join(", ");
};
