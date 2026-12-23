import { pick, seedOf } from "../renderer/ballpark/variety";

/**
 * The joke commercials between innings: which breaks have one, and whose it is. It follows from the
 * game alone, so the announcers, the park's loudspeakers and the big screen all pick
 * the same one. It may still go unheard: when the break is too short, or a recording is missing.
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

/** The commercial in the break before this half, if there is one. `game` is any text for the game. */
export const commercialBefore = (game: string, inning: number, half: 0 | 1): Sponsor | null => {
  const seed = seedOf(game);
  const roll = (options: number, channel: number) => Math.floor(pick(seed, 0, channel) * options);
  const first = roll(SPONSORS.length, 80);
  const other = first + 1 + roll(SPONSORS.length - 1, 81);
  const before = inning * 2 + half - 2;
  if (before === EARLY[roll(EARLY.length, 82)]) return SPONSORS[first]!;
  if (before === LATE[roll(LATE.length, 83)]) return SPONSORS[other % SPONSORS.length]!;
  return null;
};
