import type { JerseyStripes } from "@blipit/league";

import type { TeamLook } from "../types";
import { trait } from "./traits";

/** The order decides which team gets which, so it must not change. */
const AUTOMATIC = ["frontAndSleeves", "sleeves", "pinstripes", "front"] as const;

/** The stripes of a club that nobody picked any for. It keeps them for as long as its colors. */
export const automaticStripes = ({
  primary,
  secondary,
  abbreviation,
}: Pick<TeamLook, "primary" | "secondary" | "abbreviation">): JerseyStripes => {
  const club = `${primary}${secondary}${abbreviation}`;
  return AUTOMATIC[Math.floor(trait(club, "uniform-style") * AUTOMATIC.length)];
};

/** Only home whites have pinstripes. On the road the same club has striped sleeves. */
export const stripesAt = (stripes: JerseyStripes, home: boolean): JerseyStripes =>
  stripes === "pinstripes" && !home ? "sleeves" : stripes;
