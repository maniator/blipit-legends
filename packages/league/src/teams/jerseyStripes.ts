import { fnv1a } from "../base";
import type { JerseyStripes, TeamColors } from "./types";

/** The order decides which team gets which, so it must not change. Neither must the hash below. */
const AUTOMATIC = ["frontAndSleeves", "sleeves", "pinstripes", "front"] as const;

/** The stripes of a club that nobody picked any for. Its colors and short name decide. */
export const automaticStripes = ({
  primary,
  secondary,
  abbreviation,
}: TeamColors & { abbreviation: string }): JerseyStripes => {
  const club = fnv1a(`uniform-style|${primary}${secondary}${abbreviation.toUpperCase()}`);
  const share = parseInt(fnv1a(`${club}#uniform-style`), 16) / 0x1_0000_0000;
  return AUTOMATIC[Math.floor(share * AUTOMATIC.length)];
};

/** Only home whites have pinstripes. On the road the same club has striped sleeves. */
export const stripesAt = (stripes: JerseyStripes, home: boolean): JerseyStripes =>
  stripes === "pinstripes" && !home ? "sleeves" : stripes;
