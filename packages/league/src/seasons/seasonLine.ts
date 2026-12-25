import type { SeasonRecord } from "./types";

/** Where a season stands among the seasons of one league, played one after another. */
export interface SeasonLine {
  /** The id of the league's first season, which all of its seasons share. */
  firstSeasonId: string;
  /** 1 for the first season, 2 for the one after it. */
  number: number;
}

type SeasonInLine = Pick<SeasonRecord, "id" | "featureFlags">;

/** The place of a season. One without a stored place is the first season of its own league. */
export function seasonLineOf({ id, featureFlags }: SeasonInLine): SeasonLine {
  const line = featureFlags?.line as Partial<SeasonLine> | null | undefined;
  const isValid =
    typeof line?.firstSeasonId === "string" && Number.isInteger(line.number) && line.number! > 1;
  return isValid ? (line as SeasonLine) : { firstSeasonId: id, number: 1 };
}

/** Every season of the league that `season` belongs to, first one first, abandoned ones included. */
export function seasonsOfSameLeague<T extends SeasonInLine & Pick<SeasonRecord, "createdAt">>(
  season: SeasonInLine,
  seasons: T[],
): T[] {
  const { firstSeasonId } = seasonLineOf(season);
  return seasons
    .filter((other) => seasonLineOf(other).firstSeasonId === firstSeasonId)
    .sort((a, b) => seasonLineOf(a).number - seasonLineOf(b).number || a.createdAt - b.createdAt);
}

/**
 * The finished season that the league goes on from, and the number of the one after it. Null while
 * the league has no finished season.
 *
 * An abandoned season doesn't use up its number: giving up on season 2 leaves season 2 to play,
 * which `isRestart` tells apart from a season 2 that nobody has begun.
 */
export function nextInLine(
  season: SeasonInLine,
  seasons: SeasonRecord[],
): { after: SeasonRecord; line: SeasonLine; isRestart: boolean } | null {
  const ofLeague = seasonsOfSameLeague(season, seasons);
  const after = ofLeague.filter(({ status }) => status === "complete").at(-1);
  if (!after) return null;
  const { firstSeasonId, number } = seasonLineOf(after);
  const line = { firstSeasonId, number: number + 1 };
  const isRestart = ofLeague.some(
    (other) => other.status === "abandoned" && seasonLineOf(other).number === line.number,
  );
  return { after, line, isRestart };
}

/** A season whose league's first season was given another id, as when a copy is imported. */
export function withRemappedLine<T extends SeasonInLine>(
  season: T,
  newIds: ReadonlyMap<string, string>,
): T {
  const { firstSeasonId, number } = seasonLineOf(season);
  const newId = newIds.get(firstSeasonId);
  if (number === 1 || newId === undefined) return season;
  const line: SeasonLine = { firstSeasonId: newId, number };
  return { ...season, featureFlags: { ...season.featureFlags, line } };
}
