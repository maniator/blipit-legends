import type { SeasonTeamRecord } from "@feat/league/storage/types";

export interface SeasonTeamNames {
  /** City and name, such as "Boise Owls". */
  full: string;
  /** Three letters or so, for narrow screens. */
  short: string;
}

const textOf = (value: unknown): string => (typeof value === "string" ? value.trim() : "");

/** What a season team is called, from the roster it was locked in with. */
export const seasonTeamNames = ({
  id,
  rosterSnapshot,
}: Pick<SeasonTeamRecord, "id" | "rosterSnapshot">): SeasonTeamNames => {
  const name = textOf(rosterSnapshot.name);
  const short = textOf(rosterSnapshot.abbreviation) || (name || id).slice(0, 3).toUpperCase();
  return {
    full: [textOf(rosterSnapshot.city), name].filter(Boolean).join(" ") || short,
    short,
  };
};
