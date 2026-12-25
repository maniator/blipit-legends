import { pick, seedOf } from "../renderer/ballpark/variety";

/**
 * The joke commercials and promos between innings: which breaks have one, and whose it is. It
 * follows from the game alone, so the announcers, the park's loudspeakers and the big screen all
 * pick the same one. It may still go unheard: when the break is too short, or a recording is
 * missing.
 */
export const SPONSORS = [
  "whistlestop",
  "brightwater",
  "kestrel",
  "verticopolis",
  "gumlark",
  "your_ad_here",
] as const;
export type Sponsor = (typeof SPONSORS)[number];

/**
 * The breaks that have one, by the half that follows: 1 is the bottom of the first. Each row gets
 * one commercial, so there are four a game, spread over it. The big screen has its cap game and its
 * race in between (`SHOW_BREAKS`), and before half 13 everybody sings.
 */
const BREAKS = [
  [1, 2],
  [5, 6],
  [11, 12],
  [14, 15, 16],
] as const;
/** The last of them share their breaks with the promo. */
const LATE = BREAKS.length - 1;

/** Where the big screen may have its cap game and its race: never in a break with a commercial. */
export const SHOW_BREAKS = { caps: [3, 4], derby: [7, 8, 9, 10] } as const;

const rollOf = (game: string) => {
  const seed = seedOf(game);
  return (options: number, channel: number) => Math.floor(pick(seed, 0, channel) * options);
};
/** Halves since the game began: 0 is the top of the first. */
const halfOf = (inning: number, half: 0 | 1): number => inning * 2 + half - 2;

type Roll = ReturnType<typeof rollOf>;

/** The break of this row that has its commercial. */
const breakOf = (roll: Roll, row: number): number =>
  BREAKS[row]![roll(BREAKS[row]!.length, 90 + row)]!;

/** The sponsors of this game in the order they come on, nobody twice. */
const lineupOf = (roll: Roll): Sponsor[] => {
  const left = [...SPONSORS];
  return BREAKS.map((_, row) => left.splice(roll(left.length, 80 + row), 1)[0]!);
};

/** The commercial in the break before this half, if there is one. `game` is any text for the game. */
export const commercialBefore = (game: string, inning: number, half: 0 | 1): Sponsor | null => {
  const roll = rollOf(game);
  const before = halfOf(inning, half);
  const row = BREAKS.findIndex((_, i) => breakOf(roll, i) === before);
  return lineupOf(roll)[row] ?? null;
};

/**
 * Which of the `shows` is promoted in the break before this half, if one is. There is one promo a
 * game, in a late break that the commercial leaves free.
 */
export const promoBefore = <Show>(
  shows: readonly Show[],
  game: string,
  inning: number,
  half: 0 | 1,
): Show | null => {
  const roll = rollOf(game);
  const sponsored = breakOf(roll, LATE);
  const free = BREAKS[LATE]!.filter((late) => late !== sponsored);
  if (halfOf(inning, half) !== free[roll(free.length, 94)]) return null;
  return shows[roll(shows.length, 95)] ?? null;
};
