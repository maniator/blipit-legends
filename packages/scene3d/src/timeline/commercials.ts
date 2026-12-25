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
 * The breaks that can have one, by the half that follows: 1 is the bottom of the first. There is
 * one early in a game and one late. The big screen has its race and its cap game in between, and
 * before half 13 everybody sings.
 */
const EARLY = [1, 2];
const LATE = [12, 14, 15, 16];

const rollOf = (game: string) => {
  const seed = seedOf(game);
  return (options: number, channel: number) => Math.floor(pick(seed, 0, channel) * options);
};
/** Halves since the game began: 0 is the top of the first. */
const halfOf = (inning: number, half: 0 | 1): number => inning * 2 + half - 2;

/** The commercial in the break before this half, if there is one. `game` is any text for the game. */
export const commercialBefore = (game: string, inning: number, half: 0 | 1): Sponsor | null => {
  const roll = rollOf(game);
  const first = roll(SPONSORS.length, 80);
  const other = first + 1 + roll(SPONSORS.length - 1, 81);
  const before = halfOf(inning, half);
  if (before === EARLY[roll(EARLY.length, 82)]) return SPONSORS[first]!;
  if (before === LATE[roll(LATE.length, 83)]) return SPONSORS[other % SPONSORS.length]!;
  return null;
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
  const sponsored = LATE[roll(LATE.length, 83)];
  const free = LATE.filter((late) => late !== sponsored);
  if (halfOf(inning, half) !== free[roll(free.length, 84)]) return null;
  return shows[roll(shows.length, 85)] ?? null;
};
