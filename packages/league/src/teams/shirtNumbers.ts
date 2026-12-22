import { fnv1a, seededRandom } from "../base";

/** What the rule needs to know about a player. */
export interface ShirtWearer {
  id: string;
  /** Saved with the player. Absent, or null, until they have one. */
  jerseyNumber?: number | null;
}

/** The highest number that fits on a shirt. */
export const HIGHEST_SHIRT_NUMBER = 99;
/** Drawn numbers stop here. Coaches and the manager wear higher ones. */
const HIGHEST_DRAWN = 68;
/** Draws before giving up on luck. By then nearly every number is taken. */
const DRAWS = 200;

export const isShirtNumber = (value: unknown): value is number =>
  Number.isInteger(value) && (value as number) >= 0 && (value as number) <= HIGHEST_SHIRT_NUMBER;

const draw = (teamId: string, playerId: string, taken: ReadonlySet<number>): number => {
  const next = seededRandom(parseInt(fnv1a(`number:${teamId}:${playerId}`), 16));
  const first = 1 + Math.floor(next() * HIGHEST_DRAWN);
  let number = first;
  for (let i = 0; i < DRAWS && taken.has(number); i++)
    number = 1 + Math.floor(next() * HIGHEST_DRAWN);
  if (!taken.has(number)) return number;
  const free = Array.from({ length: HIGHEST_SHIRT_NUMBER }, (_, i) => i + 1).find(
    (n) => !taken.has(n),
  );
  // Over a hundred people on one team have to share.
  return free ?? first;
};

/**
 * The number each player on a team wears, by player id. Nobody shares one.
 *
 * Saved numbers count first, and of two players saved with the same one the earlier in the list
 * keeps it: list a newcomer last. The others draw a number from their id, so the same roster gets
 * the same numbers every time, in whatever order it is listed.
 */
export const shirtNumbers = (
  teamId: string,
  players: readonly ShirtWearer[],
): Map<string, number> => {
  const numbers = new Map<string, number>();
  const taken = new Set<number>();
  const give = (id: string, number: number) => {
    numbers.set(id, number);
    taken.add(number);
  };
  for (const { id, jerseyNumber } of players)
    if (isShirtNumber(jerseyNumber) && !taken.has(jerseyNumber) && !numbers.has(id))
      give(id, jerseyNumber);
  const without = players.map(({ id }) => id).filter((id) => !numbers.has(id));
  for (const id of [...new Set(without)].sort()) give(id, draw(teamId, id, taken));
  return numbers;
};

/**
 * The numbers after a roster changed, by player id: a trade, a signing, an import or an edit.
 *
 * Whoever was on the team already comes first. A newcomer keeps their number when it is free, and
 * otherwise gets a new one. A player listed without a number still wears the one they had here.
 *
 * @param before The team as it was, empty for a new one.
 */
export const shirtNumbersAfterMoves = (
  teamId: string,
  roster: readonly ShirtWearer[],
  before: readonly ShirtWearer[],
): Map<string, number> => {
  const worn = new Map(before.map(({ id, jerseyNumber }) => [id, jerseyNumber]));
  const stayed = roster.filter(({ id }) => worn.has(id));
  const joined = roster.filter(({ id }) => !worn.has(id));
  const listed = stayed.filter(({ jerseyNumber }) => isShirtNumber(jerseyNumber));
  // After the listed ones, since a teammate may have just been given their old number.
  const unlisted = stayed.filter(({ jerseyNumber }) => !isShirtNumber(jerseyNumber));
  return shirtNumbers(teamId, [
    ...listed,
    ...unlisted.map(({ id }) => ({ id, jerseyNumber: worn.get(id) })),
    ...joined,
  ]);
};
